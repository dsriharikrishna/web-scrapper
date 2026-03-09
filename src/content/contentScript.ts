import { DomExtractor } from "../scraper/domExtractor";

console.log("Web Scraper Content Script Loaded");

chrome.runtime.onMessage.addListener((request: any, _sender: chrome.runtime.MessageSender, sendResponse: (response?: any) => void) => {
    if (request.action === "SCAN_WEBSITE") {
        console.log("Deep scanning website (including scroll)...");
        (async () => {
            try {
                const extractor = new DomExtractor();
                const data = await extractor.extract();
                sendResponse({ success: true, data });
            } catch (error) {
                console.error("Scraping failed:", error);
                sendResponse({ success: false, error: (error as Error).message });
            }
        })();
    }
    return true; // Keep message channel open for async response
});
