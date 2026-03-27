export interface ItemQuantity {
    [itemId: string]: number;
}

export interface BedroomConfig {
    items: ItemQuantity;
}

export interface BathroomConfig {
    items: ItemQuantity;
}

export interface EstimateDraft {
    segment: 'Residential' | 'Commercial';
    plan: 'Basic' | 'Standard' | 'Luxe';
    carpetArea: number;
    bedroomCount: number;
    bathroomCount: number;
    cabinCount: number;
    livingAreaItems: ItemQuantity;
    kitchenLayout: string;
    kitchenMaterial: string;
    kitchenItems: ItemQuantity;
    bedrooms: BedroomConfig[];
    bathrooms: BathroomConfig[];
    cabins: BedroomConfig[];
    savedAt: number;        // Date.now() timestamp
}

const DRAFT_KEY = "estimate_draft";

export function saveEstimateDraft(draft: EstimateDraft): void {
    try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch (e) {
        console.error("Failed to save estimate draft:", e);
    }
}

export function getEstimateDraft(): EstimateDraft | null {
    try {
        const raw = localStorage.getItem(DRAFT_KEY);
        if (!raw) return null;
        return JSON.parse(raw) as EstimateDraft;
    } catch (e) {
        console.error("Failed to read estimate draft:", e);
        return null;
    }
}

export function clearEstimateDraft(): void {
    try {
        localStorage.removeItem(DRAFT_KEY);
    } catch (e) {
        console.error("Failed to clear estimate draft:", e);
    }
}
