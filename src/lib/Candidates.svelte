<script>
    import { onMount } from 'svelte';
    import { initPym, sendHeight } from './pym.js';
    import { getPartyColor, loadPartyColors } from './colors.js';

    initPym();

    const CSV_URL = import.meta.env.VITE_CANDIDATES_CSV_URL;

    let candidates  = $state([]);
    let loading     = $state(true);
    let error       = $state(null);

    let filterGenre = $state('Tous');
    let filterParti = $state('Tous');

    let filterGenreAbandon = $state('Tous');
    let filterPartiAbandon = $state('Tous');

    let expandedBios = $state(new Set());

    function isAbandon(c) {
        if (!c.Statut) return false;
        return c.Statut.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes('abandon');
    }

    let activeCandidates  = $derived(candidates.filter(c => !isAbandon(c)));
    let abandonCandidates = $derived(candidates.filter(c => isAbandon(c)));

    const ALL_GENRES = ['Tous', 'Femme', 'Homme'];

    let allGenres = $derived(ALL_GENRES);
    let allPartis = $derived.by(() => {
        const set = new Set(activeCandidates.map(c => c.Parti).filter(Boolean));
        return ['Tous', ...Array.from(set).sort()];
    });
    function statutOrder(statut) {
        if (!statut) return 9;
        const s = statut.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        if (s === 'confirme' || s === 'declare' || s === 'declaree') return 0;
        if (s === 'probable') return 1;
        return 2;
    }

    let filteredActive = $derived.by(() => {
        return activeCandidates
            .filter(c => {
                if (filterGenre !== 'Tous' && c.Genre !== filterGenre) return false;
                if (filterParti !== 'Tous' && c.Parti !== filterParti) return false;
                return true;
            })
            .sort((a, b) => statutOrder(a.Statut) - statutOrder(b.Statut));
    });

    let allGenresAbandon = $derived(ALL_GENRES);
    let allPartisAbandon = $derived.by(() => {
        const set = new Set(abandonCandidates.map(c => c.Parti).filter(Boolean));
        return ['Tous', ...Array.from(set).sort()];
    });
    let filteredAbandon = $derived.by(() => {
        return abandonCandidates.filter(c => {
            if (filterGenreAbandon !== 'Tous' && c.Genre !== filterGenreAbandon) return false;
            if (filterPartiAbandon !== 'Tous' && c.Parti !== filterPartiAbandon) return false;
            return true;
        });
    });

    function parseCSV(text) {
        const lines = text.split('\n').filter(l => l.trim());
        if (lines.length === 0) return [];
        const headers = parseCSVLine(lines[0]);
        return lines.slice(1).map(line => {
            const values = parseCSVLine(line);
            const obj = {};
            headers.forEach((h, i) => {
                obj[h.trim()] = (values[i] || '').trim();
            });
            return obj;
        });
    }

    function parseCSVLine(line) {
        const result = [];
        let current = '';
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (inQuotes) {
                if (ch === '"' && line[i + 1] === '"') {
                    current += '"';
                    i++;
                } else if (ch === '"') {
                    inQuotes = false;
                } else {
                    current += ch;
                }
            } else {
                if (ch === '"') {
                    inQuotes = true;
                } else if (ch === ',') {
                    result.push(current);
                    current = '';
                } else {
                    current += ch;
                }
            }
        }
        result.push(current);
        return result;
    }

    onMount(async () => {
        try {
            await loadPartyColors();
            const res = await fetch(CSV_URL);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const text = await res.text();
            candidates = parseCSV(text);
        } catch (e) {
            error = e.message;
        } finally {
            loading = false;
            sendHeight();
        }
    });

    function toggleBio(key) {
        const next = new Set(expandedBios);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        expandedBios = next;
        setTimeout(() => sendHeight(), 60);
    }

    function onFilterChange() {
        expandedBios = new Set();
        setTimeout(() => sendHeight(), 60);
    }

    function computeAge(dateStr) {
        if (!dateStr) return null;
        const parts = dateStr.split('/');
        if (parts.length !== 3) return null;
        const [day, month, year] = parts.map(Number);
        const birth = new Date(year, month - 1, day);
        const today = new Date();
        let age = today.getFullYear() - birth.getFullYear();
        const m = today.getMonth() - birth.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
        return age;
    }

    function formatStatut(statut, genre) {
        if (!statut) return '';
        const s = statut.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        if (genre === 'Femme') {
            if (s === 'confirme') return 'CONFIRMÉE';
            if (s === 'declare') return 'DÉCLARÉE';
            if (s === 'probable') return 'PROBABLE';
        }
        return statut.toUpperCase();
    }

    function statusClass(statut) {
        if (!statut) return '';
        const s = statut.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        if (s === 'confirme' || s === 'declare' || s === 'declaree') return 'status-confirmed';
        if (s === 'probable') return 'status-probable';
        if (s.includes('abandon')) return 'status-abandon';
        return 'status-other';
    }
</script>

<div class="widget">
    {#if loading}
        <div class="loader">
            <div class="loader-dots">
                <span></span><span></span><span></span>
            </div>
            <p>Chargement des candidats</p>
        </div>
    {:else if error}
        <p class="state-msg error">Erreur : {error}</p>
    {:else}
        {#snippet cardContent(candidate)}
            {@const color = getPartyColor(candidate.Parti)}
            {@const key = candidate.Nom + candidate.Prenom}
            {@const expanded = expandedBios.has(key)}
            <article class="card">
                <div class="card-body">
                    <div class="photo">
                        {#if candidate.Lien_photo}
                            <img
                                src={candidate.Lien_photo}
                                alt="{candidate.Prenom} {candidate.Nom}"
                                loading="lazy"
                            />
                        {:else}
                            <svg class="placeholder-icon" viewBox="0 0 100 100">
                                <circle cx="50" cy="36" r="18"/>
                                <path d="M18 92c0-20 14-34 32-34s32 14 32 34"/>
                            </svg>
                        {/if}
                    </div>
                    <div class="card-text">
                        <div class="card-header">
                            <div>
                                <h2 class="name">
                                    {candidate.Prenom} <strong>{candidate.Nom}</strong>
                                    {#if computeAge(candidate.Date_de_naissance) != null}
                                        <span class="age">({computeAge(candidate.Date_de_naissance)} ans)</span>
                                    {/if}
                                </h2>
                                {#if candidate.Fonction}
                                    <p class="fonction">{candidate.Fonction}</p>
                                {/if}
                            </div>
                            {#if candidate.Statut}
                                <span class="status {statusClass(candidate.Statut)}">{formatStatut(candidate.Statut, candidate.Genre)}</span>
                            {/if}
                        </div>

                        {#if candidate.Parti}
                            <span class="parti" style="color:{color}">
                                <span class="parti-dot" style="background:{color}"></span>
                                {candidate.Parti}
                            </span>
                        {/if}

                        {#if candidate.Bio_courte}
                            <div class="bio-wrap" class:expanded>
                                <p class="bio">{candidate.Bio_courte}</p>
                                {#if !expanded}
                                    <div class="bio-fade"></div>
                                {/if}
                            </div>
                            <button class="voir-plus" onclick={() => toggleBio(key)}>
                                {expanded ? 'Masquer' : 'Lire la bio complète'}
                            </button>
                        {/if}
                    </div>
                </div>
            </article>
        {/snippet}

        <h2 class="section-title">Les candidats déclarés et pressentis</h2>
        <div class="filters">
            <div class="filter-row">
                <span class="filter-label">Genre</span>
                <nav class="pills">
                    {#each allGenres as g}
                        {@const hasMatch = g === 'Tous' || activeCandidates.some(c => c.Genre === g && (filterParti === 'Tous' || c.Parti === filterParti))}
                        <button
                            class="pill"
                            class:active={filterGenre === g}
                            class:disabled={!hasMatch}
                            disabled={!hasMatch}
                            onclick={() => { filterGenre = g; onFilterChange(); }}
                        >{g}</button>
                    {/each}
                </nav>
            </div>
            <div class="filter-row">
                <span class="filter-label">Parti</span>
                <nav class="pills">
                    {#each allPartis as p}
                        {@const color = p === 'Tous' ? null : getPartyColor(p)}
                        {@const hasMatch = p === 'Tous' || activeCandidates.some(c => c.Parti === p && (filterGenre === 'Tous' || c.Genre === filterGenre))}
                        <button
                            class="pill"
                            class:active={filterParti === p}
                            class:disabled={!hasMatch}
                            disabled={!hasMatch}
                            onclick={() => { filterParti = p; onFilterChange(); }}
                            style={filterParti === p && color ? `background:${color}; border-color:${color}; color:#fff` : ''}
                        >
                            {#if color && filterParti !== p}<span class="dot" style="background:{color}"></span>{/if}
                            {p}
                        </button>
                    {/each}
                </nav>
            </div>
            <span class="count">{filteredActive.length} candidat{filteredActive.length > 1 ? 's' : ''}</span>
        </div>
        {#if filteredActive.length > 0}
            <div class="cards">
                {#each filteredActive as candidate (candidate.Nom + candidate.Prenom)}
                    {@render cardContent(candidate)}
                {/each}
            </div>
        {:else}
            <p class="state-msg">Aucun candidat ne correspond aux filtres.</p>
        {/if}

        {#if abandonCandidates.length > 0}
            <h2 class="section-title">Candidats déclarés ayant abandonné en cours de route</h2>
            <div class="filters">
                <div class="filter-row">
                    <span class="filter-label">Genre</span>
                    <nav class="pills">
                        {#each allGenresAbandon as g}
                            {@const hasMatch = g === 'Tous' || abandonCandidates.some(c => c.Genre === g && (filterPartiAbandon === 'Tous' || c.Parti === filterPartiAbandon))}
                            <button
                                class="pill"
                                class:active={filterGenreAbandon === g}
                                class:disabled={!hasMatch}
                                disabled={!hasMatch}
                                onclick={() => { filterGenreAbandon = g; onFilterChange(); }}
                            >{g}</button>
                        {/each}
                    </nav>
                </div>
                <div class="filter-row">
                    <span class="filter-label">Parti</span>
                    <nav class="pills">
                        {#each allPartisAbandon as p}
                            {@const color = p === 'Tous' ? null : getPartyColor(p)}
                            {@const hasMatch = p === 'Tous' || abandonCandidates.some(c => c.Parti === p && (filterGenreAbandon === 'Tous' || c.Genre === filterGenreAbandon))}
                            <button
                                class="pill"
                                class:active={filterPartiAbandon === p}
                                class:disabled={!hasMatch}
                                disabled={!hasMatch}
                                onclick={() => { filterPartiAbandon = p; onFilterChange(); }}
                                style={filterPartiAbandon === p && color ? `background:${color}; border-color:${color}; color:#fff` : ''}
                            >
                                {#if color && filterPartiAbandon !== p}<span class="dot" style="background:{color}"></span>{/if}
                                {p}
                            </button>
                        {/each}
                    </nav>
                </div>
                <span class="count">{filteredAbandon.length} candidat{filteredAbandon.length > 1 ? 's' : ''}</span>
            </div>
            {#if filteredAbandon.length > 0}
                <div class="cards cards-abandon">
                    {#each filteredAbandon as candidate (candidate.Nom + candidate.Prenom)}
                        {@render cardContent(candidate)}
                    {/each}
                </div>
            {:else}
                <p class="state-msg">Aucun candidat ne correspond aux filtres.</p>
            {/if}
        {/if}
    {/if}
</div>

<style>
    .widget {
        width: 100%;
        font-family: 'Montserrat', sans-serif;
    }

    .loader {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;
        padding: 48px 0;
    }
    .loader p {
        font-size: .75rem;
        margin: 0;
        font-variation-settings: "wght" 545;
        letter-spacing: -0.0295rem;
    }
    .loader-dots {
        display: flex;
        gap: 6px;
    }
    .loader-dots span {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #00507d;
        animation: dot-pulse 1.2s ease-in-out infinite;
    }
    .loader-dots span:nth-child(2) { animation-delay: 0.15s; }
    .loader-dots span:nth-child(3) { animation-delay: 0.3s; }
    @keyframes dot-pulse {
        0%, 80%, 100% { opacity: 0.2; transform: scale(0.8); }
        40% { opacity: 1; transform: scale(1); }
    }
    @media (prefers-color-scheme: light) {
        .loader-dots span { background: #00507d; }
    }

    .state-msg {
        font-size: .875rem;
        padding: 24px 0;
        text-align: center;
    }

    .filters {
        margin: 16px 0;
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    .filter-row {
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .filter-label {
        font-size: .625rem;
        font-weight: 400;
        font-variation-settings: "wght" 650;
        text-transform: uppercase;
        letter-spacing: -0.0225rem;
        flex-shrink: 0;
        width: 36px;
    }
    .pills {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
    }
    .pill {
        padding: 6px 24px;
        border-radius: 9999px;
        border: 2px solid #e5e7eb;
        font-family: inherit;
        font-size: .875rem;
        font-weight: 400;
        font-variation-settings: "wght" 545;
        letter-spacing: -0.0295rem;
        cursor: pointer;
        background: transparent;
        color: #e5e7eb;
        transition: background 0.2s ease-in-out, color 0.2s ease-in-out, border-color 0.2s ease-in-out;
        display: flex;
        align-items: center;
        gap: 6px;
    }
    .pill:hover:not(:disabled) {
        background: #fff;
        color: #1e1f3a;
        border-color: #fff;
    }
    .pill.disabled {
        border-color: #beccda;
        color: #beccda;
        cursor: not-allowed;
    }
    .pill.active {
        background: #fff;
        border-color: #fff;
        color: #1e1f3a;
    }
    @media (prefers-color-scheme: light) {
        .pill {
            border-color: #00507d;
            color: #00507d;
        }
        .pill:hover:not(:disabled) {
            background: #00507d;
            color: #fff;
            border-color: #00507d;
        }
        .pill.disabled {
            border-color: #8596ad;
            color: #8596ad;
        }
        .pill.active {
            background: #003d60;
            border-color: #003d60;
            color: #fff;
        }
    }
    .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        flex-shrink: 0;
    }
    .count {
        font-size: .625rem;
        margin-top: 2px;
    }

    .cards {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 8px;
    }

    .card {
        padding: 16px;
        border-radius: .75rem;
        background: #00273d;
    }
    @media (prefers-color-scheme: light) {
        .card { background: #f3f4f6; }
    }

    .card-body {
        display: flex;
        gap: 12px;
        align-items: flex-start;
    }

    .card-text {
        flex: 1;
        min-width: 0;
    }

    .card-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 8px;
    }

    .name {
        font-size: .875rem;
        font-weight: 400;
        font-variation-settings: "wght" 545;
        letter-spacing: -0.0295rem;
        margin: 0;
        line-height: 140%;
    }
    .name strong {
        font-variation-settings: "wght" 750;
        letter-spacing: -0.023rem;
    }
    .age {
        font-weight: 400;
        font-size: .75rem;
    }
    .fonction {
        font-size: .75rem;
        margin: 2px 0 0;
        line-height: 1.4;
    }

    .status {
        flex-shrink: 0;
        font-size: .625rem;
        font-weight: 400;
        font-variation-settings: "wght" 750;
        letter-spacing: -0.023rem;
        padding: 0 6px;
        border-radius: 9999px;
        white-space: nowrap;
    }
    .status-confirmed {
        background: rgba(78,203,113,0.08);
        color: #4ECB71;
    }
    .status-probable {
        background: rgba(244,162,97,0.08);
        color: #F4A261;
    }
    .status-abandon {
        background: rgba(230,57,70,0.08);
        color: #E63946;
    }
    .status-other {
        background: rgba(255,255,255,0.04);
        color: inherit;
    }
    @media (prefers-color-scheme: light) {
        .status-confirmed { background: rgba(26,122,60,0.06); color: #1A7A3C; }
        .status-probable  { background: rgba(193,92,0,0.06);  color: #C15C00; }
        .status-abandon   { background: rgba(230,57,70,0.06); color: #C0392B; }
        .status-other     { background: rgba(0,0,0,0.03); }
    }

    .section-title {
        font-size: 1.125rem;
        font-weight: 400;
        font-variation-settings: "wght" 750;
        letter-spacing: -0.023rem;
        margin: 0 0 12px;
        line-height: 140%;
    }
    .cards-abandon {
    }

    .parti {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: .75rem;
        font-weight: 400;
        font-variation-settings: "wght" 650;
        letter-spacing: -0.0295rem;
        margin-top: 6px;
    }
    .parti-dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        flex-shrink: 0;
    }

    .bio-wrap {
        position: relative;
        max-height: 2.8em;
        overflow: hidden;
        margin-top: 8px;
    }
    .bio-wrap.expanded {
        max-height: none;
    }
    .bio-wrap.expanded .bio-fade {
        display: none;
    }
    .bio {
        font-size: .75rem;
        line-height: 1.5;
        margin: 0;
    }
    .bio-fade {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: linear-gradient(to bottom, transparent 20%, #00273d);
        pointer-events: none;
    }
    @media (prefers-color-scheme: light) {
        .bio-fade {
            background: linear-gradient(to bottom, transparent 20%, #f3f4f6);
        }
    }
    .voir-plus {
        font-family: inherit;
        font-size: .875rem;
        font-weight: 400;
        font-variation-settings: "wght" 545;
        letter-spacing: -0.0295rem;
        color: #e5e7eb;
        background: transparent;
        border: 2px solid #e5e7eb;
        border-radius: 9999px;
        padding: 6px 24px;
        cursor: pointer;
        margin: 8px auto 0;
        display: block;
        transition: background 0.2s ease-in-out, color 0.2s ease-in-out, border-color 0.2s ease-in-out;
    }
    .voir-plus:hover {
        background: #fff;
        color: #1e1f3a;
        border-color: #fff;
    }
    @media (prefers-color-scheme: light) {
        .voir-plus {
            border-color: #00507d;
            color: #00507d;
        }
        .voir-plus:hover {
            background: #00507d;
            color: #fff;
            border-color: #00507d;
        }
    }

    .photo {
        flex-shrink: 0;
        width: 56px;
        height: 56px;
        border-radius: 50%;
        overflow: hidden;
        background: #003d60;
    }
    @media (prefers-color-scheme: light) {
        .photo { background: #e5e7eb; }
    }
    .photo img {
        width: 100%;
        height: 100%;
        object-fit: cover;
    }
    .placeholder-icon {
        width: 60%;
        height: 60%;
        margin: 20%;
        fill: #8596ad;
    }

    @media (max-width: 580px) {
        .cards { grid-template-columns: 1fr; }
    }
</style>
