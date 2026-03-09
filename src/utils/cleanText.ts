// Cleans and normalizes text by removing excessive whitespace and newlines.
export const cleanText = (text: string | null | undefined): string => {
    if (!text) return "";
    return text
        .replace(/\s+/g, " ")
        .replace(/\n+/g, " ")
        .trim();
};

// Checks if a string is a valid URL or not.
export const isValidUrl = (url: string | null | undefined): boolean => {
    if (!url) return false;
    try {
        new URL(url);
        return true;
    } catch {
        return url.startsWith("/") || url.startsWith("#");
    }
};

// Shortens text while maintaining readability.
export const truncateText = (text: string, maxLength: number = 200): string => {
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength) + "...";
};
