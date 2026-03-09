import { cleanText } from "../utils/cleanText";

export interface FormField {
    label: string;
    inputType: string;
}

export interface NavbarItem {
    label: string;
    href: string;
}

export interface Section {
    sectionName: string;
    headings: string[];
    textContent: string[];
    buttons: string[];
    links: string[];
    forms: FormField[];
}

export interface TableData {
    headers: string[];
    rows: string[][];
}

export interface CardData {
    title: string;
    description: string;
}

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
    navbar: NavbarItem[];
    sidebar: string[];
    sections: Section[];
    tables: TableData[];
    cards: CardData[];
    internalLinks: string[]; // Still useful for reference
    navLabel?: string; // Label from the navbar that led here
    theme?: ThemeInfo;
}

/**
 * Core class to extract structured data from the DOM.
 */
export class DomExtractor {
    private data: ScrapedData = {
        url: window.location.href,
        title: document.title,
        navbar: [],
        sidebar: [],
        sections: [],
        tables: [],
        cards: [],
        internalLinks: [],
    };

    public async extract(): Promise<ScrapedData> {
        // First, ensure all lazy content is loaded
        await this.scrollPage();

        this.extractNavbar();
        this.extractSidebar();
        this.extractHeuristicSections();
        this.extractTables();
        this.extractCards();
        this.extractInternalLinks();
        this.extractTheme();

        // Deduplicate and clean
        this.data.sections = this.data.sections.filter(s =>
            s.headings.length > 0 || s.textContent.length > 0
        ).slice(0, 30); // Cap for performance

        return this.data;
    }

    private async scrollPage(): Promise<void> {
        const distance = 400;
        const delay = 100;
        let totalHeight = 0;
        const bodyHeight = document.body.scrollHeight;

        return new Promise((resolve) => {
            const timer = setInterval(() => {
                window.scrollBy(0, distance);
                totalHeight += distance;

                if (totalHeight >= bodyHeight) {
                    clearInterval(timer);
                    window.scrollTo(0, 0); // Scroll back to top
                    setTimeout(resolve, 500); // Wait for final renders
                }
            }, delay);
        });
    }

    private extractNavbar(): void {
        const selectors = [
            "nav", "header", ".nav", ".navbar", "#header", "#nav", ".navigation",
            "[role='navigation']", ".main_menu", ".av-main-nav-wrap", "#avia-menu",
            ".menu", ".main-menu", ".top-nav", ".navbar-nav", ".nav-menu"
        ];
        const navs = document.querySelectorAll(selectors.join(", "));
        const navItemsMap = new Map<string, string>();

        console.log(`[DomExtractor] Identifying navbar from ${navs.length} containers...`);

        navs.forEach((nav) => {
            nav.querySelectorAll("a").forEach((link) => {
                // Determine the best label for the link
                let text = "";

                // 1. Try specific menu text spans (common in themes like Enfold/Jocata)
                const menuTextSpan = link.querySelector(".avia-menu-text, .menu-text, .nav-text, .item-title");
                if (menuTextSpan) {
                    text = cleanText(menuTextSpan.textContent);
                }

                // 2. Fallback to innerText (respects visibility and hierarchy)
                if (!text || text.length < 2) {
                    text = cleanText((link as HTMLElement).innerText);
                }

                // 3. Last fallback to textContent
                if (!text || text.length < 2) {
                    text = cleanText(link.textContent);
                }

                // Get the raw href from the attribute
                const rawHref = link.getAttribute("href");
                if (!rawHref || rawHref.startsWith("javascript:") || rawHref.startsWith("#") || rawHref === "/" || rawHref === "") return;

                try {
                    const resolvedUrl = new URL(rawHref, window.location.href);
                    const href = resolvedUrl.href;

                    // Filter for meaningful links
                    if (text && text.length >= 2 && text.length < 50 && href.startsWith("http")) {
                        // Avoid duplicates by label, keep the first one
                        if (!navItemsMap.has(text)) {
                            console.log(`[DomExtractor] Found navbar item: ${text} -> ${href}`);
                            navItemsMap.set(text, href);
                        }
                    }
                } catch (e) {
                    const fallbackHref = (link as HTMLAnchorElement).href;
                    if (text && text.length >= 2 && text.length < 50 && fallbackHref.startsWith("http")) {
                        if (!navItemsMap.has(text)) {
                            navItemsMap.set(text, fallbackHref);
                        }
                    }
                }
            });
        });

        this.data.navbar = Array.from(navItemsMap.entries())
            .map(([label, href]) => ({ label, href }))
            .slice(0, 20);

        console.log(`[DomExtractor] Final navbar extracted:`, this.data.navbar);
    }

    private extractSidebar(): void {
        const selectors = ["aside", ".sidebar", "#sidebar", "[role='complementary']", ".aside", ".Menu_sidebar"];
        const asides = document.querySelectorAll(selectors.join(", "));
        const sideItems = new Set<string>();

        asides.forEach((aside) => {
            aside.querySelectorAll("a, button").forEach((link) => {
                const text = cleanText(link.textContent);
                if (text && text.length < 40 && text.length > 2) sideItems.add(text);
            });
        });

        this.data.sidebar = Array.from(sideItems).slice(0, 15);
    }

    private extractHeuristicSections(): void {
        // Find all headings as potential anchor points for sections
        const headings = Array.from(document.querySelectorAll("h1, h2, h3, h4, .title, [class*='Heading'], [class*='title']"));
        const seenElements = new Set<Element>();

        headings.forEach((heading) => {
            if (seenElements.has(heading)) return;

            const sectionName = cleanText(heading.textContent);
            if (!sectionName || sectionName.length < 3) return;

            // Look for content near this heading (siblings or parent's siblings)
            const content: string[] = [];
            const subHeadings: string[] = [];
            const buttons: string[] = [];
            const links: string[] = [];
            const forms: FormField[] = [];

            // Find the container for this section
            let container: Element | null = heading.parentElement;
            // Move up if the parent is just a wrapper for the heading
            while (container && container.children.length < 2 && container.tagName !== "BODY") {
                container = container.parentElement;
            }

            if (!container) return;

            // Extract content from this container
            container.querySelectorAll("p, span, li, .text, [class*='content']").forEach(el => {
                const txt = cleanText(el.textContent);
                if (txt && txt.length > 30 && !txt.includes(sectionName)) {
                    content.push(txt);
                    seenElements.add(el);
                }
            });

            container.querySelectorAll("h3, h4, h5, h6").forEach(h => {
                if (h !== heading) {
                    subHeadings.push(cleanText(h.textContent));
                }
            });

            container.querySelectorAll("button, a.btn, a.button, .button").forEach(b => {
                buttons.push(cleanText(b.textContent));
            });

            container.querySelectorAll("a").forEach(a => {
                const txt = cleanText(a.textContent);
                if (txt && txt.length < 40) links.push(txt);
            });

            container.querySelectorAll("form").forEach(form => {
                form.querySelectorAll("input, select, textarea").forEach(input => {
                    const label = cleanText(document.querySelector(`label[for="${input.id}"]`)?.textContent) ||
                        input.getAttribute("placeholder") ||
                        input.getAttribute("name") || "Input";
                    forms.push({ label, inputType: input.getAttribute("type") || input.tagName.toLowerCase() });
                });
            });

            this.data.sections.push({
                sectionName,
                headings: [...new Set(subHeadings)].slice(0, 5),
                textContent: [...new Set(content)].slice(0, 8),
                buttons: [...new Set(buttons)].slice(0, 5),
                links: [...new Set(links)].slice(0, 5),
                forms
            });
        });

        // If still no sections found, fallback to large div blocks
        if (this.data.sections.length === 0) {
            this.extractFallbackBlocks();
        }
    }

    private extractFallbackBlocks(): void {
        const blocks = document.querySelectorAll("div");
        blocks.forEach(block => {
            if (block.children.length > 5 && block.textContent && block.textContent.length > 200) {
                // Check if it's a content-heavy div that wasn't caught
                const pTags = block.querySelectorAll("p");
                if (pTags.length >= 2) {
                    const txt = Array.from(pTags).map(p => cleanText(p.textContent)).filter(t => t.length > 40);
                    if (txt.length > 0) {
                        this.data.sections.push({
                            sectionName: "Content Block",
                            headings: [],
                            textContent: txt.slice(0, 5),
                            buttons: [],
                            links: [],
                            forms: []
                        });
                    }
                }
            }
        });
    }

    private extractTables(): void {
        const tables = document.querySelectorAll("table");
        tables.forEach((table) => {
            const headers = Array.from(table.querySelectorAll("th")).map(th => cleanText(th.textContent));
            const rows = Array.from(table.querySelectorAll("tr")).slice(0, 10).map(tr =>
                Array.from(tr.querySelectorAll("td")).map(td => cleanText(td.textContent))
            ).filter(r => r.length > 0);

            if (headers.length > 0 || rows.length > 0) {
                this.data.tables.push({ headers, rows });
            }
        });
    }

    private extractCards(): void {
        const selectors = [".card", ".product", "[class*='item']", "[class*='card']", ".grid > div", ".flex > div"];
        const elements = document.querySelectorAll(selectors.join(", "));

        elements.forEach(el => {
            if (el.textContent && el.textContent.length > 50 && el.textContent.length < 1000) {
                const title = el.querySelector("h1, h2, h3, h4, h5, strong, .title")?.textContent;
                const desc = el.querySelector("p, .description, [class*='desc']")?.textContent;

                if (title && cleanText(title).length > 2) {
                    this.data.cards.push({
                        title: cleanText(title),
                        description: cleanText(desc) || ""
                    });
                }
            }
        });

        // Remove duplicates and too many cards
        const seen = new Set();
        this.data.cards = this.data.cards.filter(c => {
            if (seen.has(c.title)) return false;
            seen.add(c.title);
            return true;
        }).slice(0, 20);
    }

    private extractInternalLinks(): void {
        const origin = window.location.origin;
        const links = Array.from(document.querySelectorAll("a[href]")) as HTMLAnchorElement[];
        const internal = new Set<string>();

        links.forEach(a => {
            try {
                const url = new URL(a.href, window.location.href);
                // Only follow internal links, avoid hashes and common non-html files
                if (url.origin === origin && !url.hash && !url.pathname.match(/\.(png|jpg|jpeg|gif|pdf|zip|css|js)$/i)) {
                    internal.add(url.href);
                }
            } catch (e) {
                // Ignore invalid URLs
            }
        });

        this.data.internalLinks = Array.from(internal).slice(0, 50);
    }

    private extractTheme(): void {
        const rgbToHex = (rgb: string) => {
            if (!rgb || !rgb.startsWith('rgb')) return rgb;
            const parts = rgb.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*(\d+(?:\.\d+)?))?\)$/);
            if (!parts) return rgb;
            const r = parseInt(parts[1]).toString(16).padStart(2, '0');
            const g = parseInt(parts[2]).toString(16).padStart(2, '0');
            const b = parseInt(parts[3]).toString(16).padStart(2, '0');
            return `#${r}${g}${b}`.toUpperCase();
        };

        const getStyle = (el: Element | null, prop: string) => {
            if (!el) return "";
            return window.getComputedStyle(el).getPropertyValue(prop);
        };

        // 1. Detect background and text
        const bodyBg = getStyle(document.body, "background-color");
        const bodyText = getStyle(document.body, "color");

        // 2. Detect primary color (from buttons or active nav items)
        const primarySelectors = [
            "button[type='submit']", ".btn-primary", ".button-primary",
            ".active", ".current-menu-item a", ".nav-link.active",
            "header", ".navbar", ".main_menu"
        ];

        let primary = "";
        for (const sel of primarySelectors) {
            const el = document.querySelector(sel);
            if (el) {
                const bg = getStyle(el, "background-color");
                if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") {
                    primary = bg;
                    break;
                }
                const border = getStyle(el, "border-color");
                if (border && border !== "rgba(0, 0, 0, 0)" && border !== "transparent") {
                    primary = border;
                    break;
                }
            }
        }

        // 3. Detect secondary/accent
        const h1 = document.querySelector("h1");
        const h2 = document.querySelector("h2");
        const secondary = getStyle(h1, "color") || getStyle(h2, "color");
        const accent = getStyle(document.querySelector("a"), "color");

        // 4. Check CSS Variables (Theme specific)
        const rootStyles = window.getComputedStyle(document.documentElement);
        const findVar = () => {
            const vars = ["--primary-color", "--primary", "--brand-primary", "--accent", "--primary-hex"];
            for (const v of vars) {
                const val = rootStyles.getPropertyValue(v);
                if (val && val.trim()) return val.trim();
            }
            return "";
        };

        const primaryFromVar = findVar();

        this.data.theme = {
            primary: rgbToHex(primaryFromVar || primary || "#3b82f6"),
            secondary: rgbToHex(secondary || "#64748b"),
            accent: rgbToHex(accent || "#f59e0b"),
            background: rgbToHex(bodyBg || "#ffffff"),
            text: rgbToHex(bodyText || "#000000")
        };

        console.log(`[DomExtractor] Theme detected:`, this.data.theme);
    }
}
