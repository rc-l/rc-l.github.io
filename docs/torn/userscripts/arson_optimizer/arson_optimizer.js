// ==UserScript==
// @name         Torn Arson Optimizer
// @namespace    brandhout.arsonoptimizer
// @version      0.1.0
// @description  Shows the optimal arson execution, expected payout per nerve and required total nerve next to each arson job, based on community stats.
// @author       Brandhout
// @match        https://www.torn.com/page.php?sid=crimes*
// @grant        none
// @run-at       document-end
// ==/UserScript==

(function() {
    'use strict';

    const API_BASE_URL = 'https://REPLACE-WITH-API-ENDPOINT.execute-api.eu-west-1.amazonaws.com';
    const API_KEY_STORAGE = 'arsonOptimizerApiKey';
    const CACHE_STORAGE = 'arsonOptimizerStatsCache';
    const CACHE_TTL_MS = 10 * 60 * 1000;
    const DEBOUNCE_MS = 300;

    let debounceTimer = null;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    function init() {
        const body = document.querySelector('body[data-page="crimes"]');
        if (!body) return;

        injectStyles();

        const contentWrapper = document.querySelector('.content-wrapper');
        if (!contentWrapper) return;

        const observer = new MutationObserver(() => {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(enhanceJobTiles, DEBOUNCE_MS);
        });
        observer.observe(contentWrapper, { childList: true, subtree: true });

        enhanceJobTiles();
    }

    function getApiKey() {
        let key = localStorage.getItem(API_KEY_STORAGE);
        if (!key) {
            key = prompt('Enter your Torn API key (stored locally in this browser only):');
            if (key) localStorage.setItem(API_KEY_STORAGE, key.trim());
        }
        return key;
    }

    function findJobTiles() {
        const wrapper = document.querySelector('.content-wrapper');
        if (!wrapper) return [];
        const tiles = wrapper.querySelectorAll('li[class*="crime"], li[class*="job"], [class*="crimeItem"]');
        return Array.from(tiles).filter((tile) => !tile.querySelector('.arson-opt'));
    }

    function jobNameFromTile(tile) {
        const heading = tile.querySelector('h4, h5, h6, .title, [class*="title"], strong, b');
        const source = heading || tile;
        return source.textContent.trim().replace(/\s+/g, ' ').slice(0, 60);
    }

    async function enhanceJobTiles() {
        const apiKey = getApiKey();
        if (!apiKey) return;

        const tiles = findJobTiles();
        for (const tile of tiles) {
            const jobName = jobNameFromTile(tile);
            if (!jobName) continue;
            const stats = await fetchStats(jobName, apiKey);
            renderStats(tile, stats);
        }
    }

    async function fetchStats(jobName, apiKey) {
        const cache = readCache();
        const cached = cache[jobName];
        if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return cached.data;

        try {
            const response = await fetch(`${API_BASE_URL}/arson/stats?job=${encodeURIComponent(jobName)}`, {
                headers: { 'x-torn-api-key': apiKey }
            });
            if (!response.ok) return null;
            const data = await response.json();
            cache[jobName] = { fetchedAt: Date.now(), data };
            writeCache(cache);
            return data;
        } catch (err) {
            return cached ? cached.data : null;
        }
    }

    function readCache() {
        try {
            return JSON.parse(localStorage.getItem(CACHE_STORAGE)) || {};
        } catch (err) {
            return {};
        }
    }

    function writeCache(cache) {
        localStorage.setItem(CACHE_STORAGE, JSON.stringify(cache));
    }

    function renderStats(tile, stats) {
        const container = document.createElement('div');
        container.className = 'arson-opt';

        if (!stats || !stats.optimal) {
            container.textContent = 'No community data yet';
            tile.appendChild(container);
            return;
        }

        const sequence = stats.optimal.sequence || [];
        const stokeIndex = sequence.findIndex((s) => s.type === 'stoke');
        const fuels = sequence.slice(0, stokeIndex === -1 ? sequence.length : stokeIndex).filter((s) => s.type === 'fuel');
        const stoke = stokeIndex === -1 ? null : sequence[stokeIndex];
        const afterStoke = stokeIndex === -1 ? [] : sequence.slice(stokeIndex + 1);

        const lines = [];
        if (fuels.length > 0) {
            lines.push('Fuels: ' + fuels.map((f) => `${f.count}x ${f.item}`).join(', '));
        }
        if (stoke) {
            lines.push(`Stoke x${stoke.count}`);
        }
        if (afterStoke.length > 0) {
            lines.push('After stoke: ' + afterStoke.map(formatAfterStokeStep).join(' -> '));
        }

        for (const line of lines) {
            const div = document.createElement('div');
            div.className = 'arson-opt-line';
            div.textContent = line;
            container.appendChild(div);
        }

        const summary = document.createElement('div');
        summary.className = 'arson-opt-line arson-opt-summary';
        const perNerve = stats.avgPayoutPerNerve != null ? `$${Math.round(stats.avgPayoutPerNerve).toLocaleString()}/nerve` : 'n/a';
        const totalNerve = stats.avgTotalNerve != null ? `${stats.avgTotalNerve} nerve` : 'n/a';
        summary.textContent = `${perNerve} | ${totalNerve} | ${stats.samples} samples`;
        container.appendChild(summary);

        tile.appendChild(container);
    }

    function formatAfterStokeStep(step) {
        if (step.type === 'wait') return `wait ${step.seconds}s`;
        if (step.type === 'dampen') return `${step.count}x Dampen (${step.item})`;
        if (step.type === 'stoke') return `Stoke x${step.count}`;
        return `${step.count}x ${step.item}`;
    }

    function injectStyles() {
        if (document.getElementById('arson-opt-styles')) return;
        const style = document.createElement('style');
        style.id = 'arson-opt-styles';
        style.textContent = `
            .arson-opt {
                display: block;
                width: 100%;
                margin-top: 4px;
                padding: 4px 6px;
                border-top: 1px solid rgba(255,255,255,0.15);
                font-size: 11px;
                line-height: 1.4;
                color: #d8d8d8;
                word-wrap: break-word;
            }
            .arson-opt-line { display: block; white-space: normal; }
            .arson-opt-summary { color: #7fd67f; font-weight: bold; }
            li[class*="crime"], li[class*="job"], [class*="crimeItem"] { height: auto !important; min-height: 0 !important; }
        `;
        document.head.appendChild(style);
    }
})();
