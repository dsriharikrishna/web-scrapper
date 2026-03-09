import type { ScrapedData } from "../scraper/domExtractor";

chrome.runtime.onInstalled.addListener(() => {
    console.log("Web Scraper Extension Installed");
});

// Initial state from storage
let isCrawling = false;

// Sync isCrawling from storage on start
chrome.storage.local.get(["isCrawling"], (res) => {
    isCrawling = !!res.isCrawling;
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    console.log("[Background] Message:", message.action);
    if (message.action === "SCRAPE_NAVBAR_LINKS") {
        if (isCrawling) {
            console.warn("[Background] Scrape busy");
            sendResponse({ success: false, error: "A scrape session is already in progress." });
            return true;
        }

        const { links } = message;
        console.log(`[Background] Starting flow for ${links.length} links`);

        // Reset storage for new scrape
        chrome.storage.local.set({
            isCrawling: true,
            crawlResults: {},
            crawlProgress: { current: 0, total: links.length, lastUrl: "" }
        });

        handleNavbarScrape(links).then(data => {
            console.log("[Background] Flow complete with", Object.keys(data).length, "items");
            // Final response if popup is still open
            sendResponse({ success: true, data });
        }).catch(err => {
            console.error("[Background] Flow error:", err);
            chrome.storage.local.set({ isCrawling: false });
            sendResponse({ success: false, error: err.message });
        });
        return true;
    }
});

async function handleNavbarScrape(links: { label: string, href: string }[]): Promise<Record<string, ScrapedData>> {
    isCrawling = true;
    const results: Record<string, ScrapedData> = {};
    const total = links.length;

    for (let i = 0; i < total; i++) {
        const { label, href } = links[i];
        console.log(`[Background] Scraping (${i + 1}/${total}): ${label}`);

        try {
            const data = await scrapePage(href);
            data.navLabel = label;
            results[label] = data;

            // Update storage at each step for persistence
            await chrome.storage.local.set({
                crawlResults: results,
                crawlProgress: { current: i + 1, total: total, lastUrl: href }
            });

            // Notify any open popups
            chrome.runtime.sendMessage({
                action: "CRAWL_PROGRESS",
                current: i + 1,
                total: total,
                lastUrl: href,
                results: results
            }).catch(() => { });
        } catch (err) {
            console.error(`[Background] Error on ${label}:`, err);
        }
    }

    isCrawling = false;
    await chrome.storage.local.set({ isCrawling: false });
    return results;
}

async function scrapePage(url: string): Promise<ScrapedData> {
    return new Promise(async (resolve, reject) => {
        try {
            const tab = await chrome.tabs.create({ url, active: false });

            const timeout = setTimeout(() => {
                chrome.tabs.remove(tab.id!);
                reject(new Error(`Timeout scraping ${url}`));
            }, 30000);

            chrome.tabs.onUpdated.addListener(function listener(tabId, info) {
                if (tabId === tab.id && info.status === "complete") {
                    chrome.tabs.onUpdated.removeListener(listener);

                    // Inject content script
                    chrome.scripting.executeScript({
                        target: { tabId: tab.id! },
                        files: ["contentScript.js"]
                    }).then(() => {
                        // Start scan
                        chrome.tabs.sendMessage(tab.id!, { action: "SCAN_WEBSITE" }, (response) => {
                            const error = chrome.runtime.lastError;
                            clearTimeout(timeout);
                            chrome.tabs.remove(tab.id!);

                            if (error) {
                                reject(new Error(`Message failed for ${url}: ${error.message}`));
                            } else if (response && response.success) {
                                resolve(response.data);
                            } else {
                                reject(new Error(response?.error || `Unknown scan error on ${url}`));
                            }
                        });
                    }).catch(err => {
                        clearTimeout(timeout);
                        chrome.tabs.remove(tab.id!);
                        reject(err);
                    });
                }
            });
        } catch (err) {
            reject(err);
        }
    });
}
