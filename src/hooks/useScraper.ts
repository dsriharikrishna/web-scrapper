import { useState, useCallback, useEffect } from 'react';

export interface ThemeInfo {
    primary: string;
    secondary: string;
    accent: string;
    background: string;
    text: string;
}

export interface ScrapedData {
    url: string;
    title: string;
    navbar: { label: string; href: string }[];
    sidebar: string[];
    sections: any[];
    tables: any[];
    cards: any[];
    navLabel?: string;
    theme?: ThemeInfo;
}

export interface ScraperState {
    loading: boolean;
    data: ScrapedData | ScrapedData[] | null;
    error: string | null;
    progress?: number;
    total?: number;
    isCrawling: boolean;
}

export function useScraper() {
    const [state, setState] = useState<ScraperState>({
        loading: false,
        data: null,
        error: null,
        isCrawling: false,
        progress: 0,
        total: 0
    });

    useEffect(() => {
        // 1. Initial load from storage
        chrome.storage.local.get(["isCrawling", "crawlProgress", "crawlResults"], (res) => {
            const isCrawling = !!res.isCrawling;
            const progress = (res.crawlProgress || { current: 0, total: 0 }) as any;
            const results = (res.crawlResults || null) as any;

            setState(prev => ({
                ...prev,
                isCrawling: isCrawling,
                progress: progress.current || 0,
                total: progress.total || 0,
                data: isCrawling ? results : (prev.data || results)
            }));
        });

        // 2. Listen for runtime messages (for immediate UI updates)
        const messageListener = (message: any) => {
            if (message.action === "CRAWL_PROGRESS") {
                setState(prev => ({
                    ...prev,
                    progress: message.current,
                    total: message.total,
                    data: message.results || prev.data
                }));
            }
        };

        // 3. Listen for storage changes (handles persistence)
        const storageListener = (changes: { [key: string]: chrome.storage.StorageChange }) => {
            setState(prev => {
                const newState = { ...prev };
                if (changes.isCrawling) newState.isCrawling = !!changes.isCrawling.newValue;
                if (changes.crawlProgress && changes.crawlProgress.newValue) {
                    const val = changes.crawlProgress.newValue as any;
                    newState.progress = val.current || 0;
                    newState.total = val.total || 0;
                }
                if (changes.crawlResults) {
                    newState.data = changes.crawlResults.newValue as any;
                }
                return newState;
            });
        };

        chrome.runtime.onMessage.addListener(messageListener);
        chrome.storage.onChanged.addListener(storageListener);

        return () => {
            chrome.runtime.onMessage.removeListener(messageListener);
            chrome.storage.onChanged.removeListener(storageListener);
        };
    }, []);

    const scanPage = useCallback(async () => {
        setState(prev => ({ ...prev, loading: true, error: null, data: null, isCrawling: false }));
        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (!tab?.id || !tab.url) throw new Error("No active tab found");

            // Avoid restricted pages
            if (tab.url.startsWith("chrome://") || tab.url.startsWith("edge://") || tab.url.startsWith("about:") || tab.url.startsWith("https://chrome.google.com")) {
                throw new Error("Cannot scan system or store pages. Please go to a regular website.");
            }

            let response;
            try {
                response = await chrome.tabs.sendMessage(tab.id, { action: "SCAN_WEBSITE" });
            } catch (err) {
                console.log("Initial message failed, attempting script injection...", err);
                try {
                    await chrome.scripting.executeScript({
                        target: { tabId: tab.id },
                        files: ["contentScript.js"]
                    });
                    await new Promise(resolve => setTimeout(resolve, 300));
                    response = await chrome.tabs.sendMessage(tab.id, { action: "SCAN_WEBSITE" });
                } catch (injectErr) {
                    console.error("Injection failed:", injectErr);
                    throw new Error("Could not connect to the page. Please refresh the website and try again.");
                }
            }

            if (response && response.success) {
                setState(prev => ({ ...prev, data: response.data, loading: false }));
            } else {
                throw new Error(response?.error || "Failed to scan website structure.");
            }
        } catch (err) {
            console.error("Scraper Hook Error:", err);
            const msg = (err as Error).message || String(err);
            let finalMsg = msg;

            const lowerMsg = msg.toLowerCase();
            const isConnectionError =
                lowerMsg.includes("receiving end does not exist") ||
                lowerMsg.includes("could not establish connection") ||
                lowerMsg.includes("extension context invalidated") ||
                lowerMsg.includes("message channel closed") ||
                lowerMsg.includes("connection to the page");

            if (isConnectionError) {
                finalMsg = "Connection lost. Please REFRESH the webpage (F5) and try scanning again. This usually happens after an extension update.";
            }

            setState(prev => ({ ...prev, error: finalMsg, loading: false }));
        }
    }, []);

    const scrapeNavbarFlow = useCallback(async () => {
        setState(prev => ({
            ...prev,
            loading: true,
            error: null,
            data: null,
            isCrawling: true,
            progress: 0,
            total: 0
        }));

        try {
            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (!tab?.id || !tab.url) throw new Error("No active tab with URL found");

            let navbarItems = [];

            // Check if we already have the navbar from a previous scanPage
            if (state.data && !Array.isArray(state.data) && (state.data as any).navbar && (state.data as any).navbar.length > 0) {
                navbarItems = (state.data as any).navbar;
                console.log("[useScraper] Using already scanned navbar items:", navbarItems.length);
            } else {
                console.log("[useScraper] Performing initial scan to find navbar...");
                const firstResponse = await chrome.tabs.sendMessage(tab.id, { action: "SCAN_WEBSITE" });
                if (!firstResponse?.success) {
                    throw new Error("Failed to scan current page to find navbar.");
                }
                navbarItems = firstResponse.data.navbar;
            }

            if (!navbarItems || navbarItems.length === 0) {
                throw new Error("No navbar items found on this page.");
            }

            setState(prev => ({ ...prev, total: navbarItems.length }));

            // 2. Request background to start sequential navbar scraping
            const response = await chrome.runtime.sendMessage({
                action: "SCRAPE_NAVBAR_LINKS",
                links: navbarItems // Send full {label, href} objects
            });

            if (response && response.success) {
                setState(prev => ({ ...prev, data: response.data, loading: false, isCrawling: false }));
            } else {
                throw new Error(response?.error || "Failed to scrape navbar links.");
            }
        } catch (err) {
            setState(prev => ({ ...prev, error: (err as Error).message, loading: false, isCrawling: false }));
        }
    }, []);

    const clearData = useCallback(() => {
        setState({
            loading: false,
            data: null,
            error: null,
            isCrawling: false,
        });
    }, []);


    return {
        ...state,
        scanPage,
        scrapeNavbarFlow,
        clearData,
        setState
    };
}
