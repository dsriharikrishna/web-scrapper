import { useState } from "react";
import { Download, Copy, Search, Check, Globe, Layout, Code } from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

import { useScraper } from "../hooks/useScraper";

export default function Popup() {
    const { loading, data, error, isCrawling, progress, total, scanPage, scrapeNavbarFlow, clearData } = useScraper();
    const [copied, setCopied] = useState(false);
    const [activeTab, setActiveTab] = useState<string>("Full JSON");

    const copyToClipboard = () => {
        if (!data) return;
        const exportData = (activeTab === "Full JSON" || !isRecordData(data))
            ? data
            : (data as any)[activeTab];
        navigator.clipboard.writeText(JSON.stringify(exportData, null, 2));
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const downloadJson = () => {
        if (!data) return;
        const isRecord = isRecordData(data);
        const exportData = (activeTab === "Full JSON" || !isRecord)
            ? data
            : (data as any)[activeTab];

        const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;

        const timestamp = new Date().getTime();
        const filename = isRecord
            ? (activeTab === "Full JSON" ? `merged-scrape-${timestamp}.json` : `${activeTab.toLowerCase().replace(/\s+/g, '-')}-${timestamp}.json`)
            : `scraped-data-${timestamp}.json`;

        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
    };

    const isScrapedData = (val: any): val is any => {
        return val && typeof val === 'object' && !Array.isArray(val) && 'url' in val;
    };

    const isRecordData = (val: any): val is Record<string, any> => {
        return val && typeof val === 'object' && !Array.isArray(val) && !('url' in val);
    };

    const getStats = () => {
        const d = data as any;
        if (!d) return { sections: 0, tables: 0, cards: 0 };

        if (isScrapedData(d)) {
            return {
                sections: d.sections?.length || 0,
                tables: d.tables?.length || 0,
                cards: d.cards?.length || 0
            };
        }

        if (isRecordData(d)) {
            const entries = Object.values(d) as any[];
            return entries.reduce((acc: any, curr: any) => ({
                sections: acc.sections + (curr.sections?.length || 0),
                tables: acc.tables + (curr.tables?.length || 0),
                cards: acc.cards + (curr.cards?.length || 0)
            }), { sections: 0, tables: 0, cards: 0 });
        }

        return { sections: 0, tables: 0, cards: 0 };
    };

    const stats = getStats() as { sections: number, tables: number, cards: number };

    return (
        <div className="w-[450px] min-h-[600px] bg-slate-950 text-slate-200 flex flex-col p-6 font-sans selection:bg-primary-500/30">
            {/* Header */}
            <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-3">
                    <div className="p-2 bg-primary-600 rounded-xl shadow-lg shadow-primary-500/20">
                        <Layout className="w-6 h-6 text-white" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">
                            Structure Scraper
                        </h1>
                        <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">Web to JSON Engine</p>
                    </div>
                </div>
                <div className="flex gap-2">
                    {data && (
                        <>
                            <button
                                onClick={downloadJson}
                                className="p-2 hover:bg-slate-800 rounded-lg transition-colors text-slate-400 hover:text-white"
                                title="Download JSON"
                            >
                                <Download className="w-5 h-5" />
                            </button>
                            <button
                                onClick={copyToClipboard}
                                className="p-2 hover:bg-slate-800 rounded-lg transition-colors text-slate-400 hover:text-white"
                                title="Copy to Clipboard"
                            >
                                {copied ? <Check className="w-5 h-5 text-green-500" /> : <Copy className="w-5 h-5" />}
                            </button>
                            <button
                                onClick={clearData}
                                className="p-2 hover:bg-slate-800 rounded-lg transition-colors text-slate-400 hover:rotate-90"
                                title="Clear Data"
                            >
                                <Globe className="w-5 h-5" />
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Main Actions */}
            <div className="flex flex-col gap-3">
                <button
                    onClick={() => scanPage()}
                    disabled={loading}
                    className={cn(
                        "w-full py-4 px-6 rounded-2xl font-semibold flex items-center justify-center gap-3 transition-all duration-300 shadow-xl",
                        loading && !isCrawling
                            ? "bg-slate-800 text-slate-500 cursor-not-allowed"
                            : "bg-primary-600 hover:bg-primary-500 text-white shadow-primary-500/20 hover:shadow-primary-500/40 active:scale-[0.98]"
                    )}
                >
                    {loading && !isCrawling ? (
                        <>
                            <div className="w-5 h-5 border-2 border-slate-500 border-t-white rounded-full animate-spin" />
                            Deep Scanning...
                        </>
                    ) : (
                        <>
                            <Search className="w-5 h-5" />
                            Thorough Scan
                        </>
                    )}
                </button>

                <button
                    onClick={() => scrapeNavbarFlow()}
                    disabled={loading}
                    className={cn(
                        "w-full py-4 px-6 rounded-2xl font-semibold flex flex-col items-center justify-center gap-1 transition-all duration-300 border border-slate-800",
                        isCrawling
                            ? "bg-slate-800 text-slate-300 cursor-not-allowed"
                            : "bg-slate-900/50 hover:bg-slate-800 text-slate-300 hover:text-white"
                    )}
                >
                    {isCrawling ? (
                        <>
                            <div className="flex items-center gap-3">
                                <div className="w-5 h-5 border-2 border-slate-700 border-t-primary-500 rounded-full animate-spin" />
                                <span className="text-sm">Scraping Navbar ({progress}/{total})</span>
                            </div>
                            <div className="w-full h-1 bg-slate-700 rounded-full mt-2 overflow-hidden">
                                <div
                                    className="h-full bg-primary-500 transition-all duration-500"
                                    style={{ width: `${(progress || 0) / (total || 1) * 100}%` }}
                                />
                            </div>
                        </>
                    ) : (
                        <div className="flex items-center gap-3">
                            <Globe className="w-5 h-5" />
                            <span>Scrape Navbar Links</span>
                        </div>
                    )}
                </button>
            </div>

            {/* Error State */}
            {error && (
                <div className="mt-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm flex flex-col gap-3 animate-in fade-in slide-in-from-top-2 duration-300">
                    <div className="flex gap-3">
                        <div className="shrink-0">⚠️</div>
                        <p>{error}</p>
                    </div>
                    {(error.toLowerCase().includes("refresh") || error.toLowerCase().includes("connection")) && (
                        <button
                            onClick={async () => {
                                const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
                                if (tab?.id) {
                                    chrome.tabs.reload(tab.id);
                                    window.close();
                                }
                            }}
                            className="mt-2 w-full py-2 px-4 bg-red-500/20 hover:bg-red-500/30 text-red-400 rounded-lg font-bold transition-colors border border-red-500/30 active:scale-95"
                        >
                            Refresh Webpage Now
                        </button>
                    )}
                </div>
            )}

            {/* Content Area */}
            <div className="mt-8 flex-1 flex flex-col min-h-0">
                {!data && !loading && !error && (
                    <div className="flex-1 flex flex-col items-center justify-center text-center opacity-40">
                        <div className="w-16 h-16 bg-slate-900 rounded-full flex items-center justify-center mb-4 border border-slate-800">
                            <Search className="w-8 h-8" />
                        </div>
                        <p className="text-sm px-8">Extract structure from one page or crawl the entire website automatically.</p>
                    </div>
                )}

                {data && (
                    <div className="flex-1 flex flex-col min-h-0 bg-slate-900/50 rounded-2xl border border-slate-800/50 backdrop-blur-sm p-4 overflow-hidden animate-in fade-in zoom-in-95 duration-500">
                        {/* Tabs Bar */}
                        {isRecordData(data) && (
                            <div className="flex border-b border-slate-800 mb-3 overflow-x-auto no-scrollbar gap-1 pb-1">
                                <button
                                    onClick={() => setActiveTab("Full JSON")}
                                    className={cn(
                                        "px-3 py-1 text-[10px] font-bold rounded-t-lg transition-all whitespace-nowrap uppercase tracking-tighter",
                                        activeTab === "Full JSON"
                                            ? "bg-primary-600 text-white"
                                            : "text-slate-500 hover:text-slate-300 hover:bg-slate-800"
                                    )}
                                >
                                    Full JSON
                                </button>
                                {Object.keys(data as any).map(label => (
                                    <button
                                        key={label}
                                        onClick={() => setActiveTab(label)}
                                        className={cn(
                                            "px-3 py-1 text-[10px] font-bold rounded-t-lg transition-all whitespace-nowrap uppercase tracking-tighter",
                                            activeTab === label
                                                ? "bg-slate-700 text-white"
                                                : "text-slate-500 hover:text-slate-300 hover:bg-slate-800"
                                        )}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                        )}

                        <div className="flex items-center justify-between mb-3 px-1 text-xs font-bold text-slate-500 uppercase">
                            <span>
                                {isRecordData(data)
                                    ? (activeTab === "Full JSON" ? `Full Dataset (${Object.keys(data as any).length} Pages)` : `Page: ${activeTab}`)
                                    : 'Extracted Structure'}
                            </span>
                            <span className="flex items-center gap-1">
                                <Code className="w-3 h-3" />
                                V1.0 - Thorough
                            </span>
                        </div>
                        <div className="flex-1 overflow-auto custom-scrollbar">
                            <pre className="text-[11px] font-mono text-primary-300 whitespace-pre-wrap break-all">
                                {JSON.stringify(activeTab === "Full JSON" || !isRecordData(data) ? data : (data as any)[activeTab], null, 2)}
                            </pre>
                        </div>
                    </div>
                )}
            </div>

            {/* Footer Stats & Branding */}
            {data && (
                <div className="mt-6 flex flex-col gap-4">
                    {/* Branding Swatches */}
                    {(() => {
                        const currentData = activeTab === "Full JSON" || !isRecordData(data)
                            ? (isRecordData(data) ? Object.values(data)[0] : data)
                            : (data as any)[activeTab];

                        const theme = currentData?.theme as any;
                        if (!theme) return null;

                        return (
                            <div className="p-3 bg-slate-900/50 border border-slate-800 rounded-xl animate-in fade-in slide-in-from-bottom-2 duration-500">
                                <div className="text-[9px] uppercase tracking-widest text-slate-500 font-bold mb-3 flex items-center justify-between">
                                    <span>Detected Branding Colors</span>
                                    <span className="text-primary-500/50 italic px-2 bg-primary-500/5 rounded">Theme Profile</span>
                                </div>
                                <div className="flex items-center justify-between px-2">
                                    <ColorSwatch label="Primary" color={theme.primary} />
                                    <ColorSwatch label="Secondary" color={theme.secondary} />
                                    <ColorSwatch label="Accent" color={theme.accent} />
                                    <ColorSwatch label="Background" color={theme.background} />
                                    <ColorSwatch label="Text" color={theme.text} />
                                </div>
                            </div>
                        );
                    })()}

                    <div className="grid grid-cols-3 gap-3">
                        <StatBox label="Total Sections" value={stats.sections} />
                        <StatBox label="Total Tables" value={stats.tables} />
                        <StatBox label="Total Cards" value={stats.cards} />
                    </div>
                </div>
            )}
        </div>
    );
}

function ColorSwatch({ label, color }: { label: string; color: string }) {
    return (
        <div className="flex flex-col items-center gap-1.5 group">
            <div
                className="w-8 h-8 rounded-full border border-white/10 shadow-lg transition-transform group-hover:scale-110 duration-300"
                style={{ backgroundColor: color }}
                title={`${label}: ${color}`}
            />
            <span className="text-[8px] font-bold text-slate-500 uppercase tracking-tighter truncate w-12 text-center">{color}</span>
        </div>
    );
}

function StatBox({ label, value }: { label: string; value: number }) {
    return (
        <div className="bg-slate-900/80 border border-slate-800 p-3 rounded-xl text-center">
            <div className="text-lg font-bold text-white">{value}</div>
            <div className="text-[9px] uppercase tracking-wider text-slate-500 font-bold">{label}</div>
        </div>
    );
}
