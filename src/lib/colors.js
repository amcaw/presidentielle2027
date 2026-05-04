const COLORS_CSV_URL = import.meta.env.VITE_COLORS_CSV_URL;

export const DEFAULT_PARTY_COLOR = '#6c757d';

let partyColors = {};

export async function loadPartyColors() {
    const res = await fetch(COLORS_CSV_URL);
    if (!res.ok) throw new Error(`Failed to load colors: HTTP ${res.status}`);
    const text = await res.text();
    const lines = text.split('\n').filter(l => l.trim());
    for (let i = 1; i < lines.length; i++) {
        const first = lines[i].indexOf(',');
        if (first === -1) continue;
        const parti = lines[i].slice(0, first).trim();
        const couleur = lines[i].slice(first + 1).trim();
        if (parti && couleur) {
            partyColors[parti] = couleur;
        }
    }
}

export function getPartyColor(parti) {
    if (!parti) return DEFAULT_PARTY_COLOR;
    return partyColors[parti.trim()] ?? DEFAULT_PARTY_COLOR;
}
