import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const resourcesDir = fileURLToPath(new URL('../resources/', import.meta.url));

const EXCLUDE = new Set(['index.html', 'search.html', 'resources.js', 'search.js', 'resources.css', 'search.css', 'fmhy-icons.css', 'favicon.ico']);
const LOCAL_START_MARKER = '<div class="resources-content vp-doc">';

function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function collectElementIds(html) {
    const ids = new Set();
    const idRegex = /(?:id|name)=["']([^"']+)["']/g;
    let m;
    while ((m = idRegex.exec(html)) !== null) {
        ids.add(m[1]);
    }
    return ids;
}

function sanitizeContent(rawContent, mirroredSlugs) {
    let content = rawContent;

    content = content.replace(/ data-v-[a-z0-9]+=""/g, '');
    content = content.replace(/ data-v-[a-z0-9]+/g, '');

    content = content.replace(/<!--\[-->\s*<div class="feedback-widget[\s\S]*?<!--\]-->/g, '');
    content = content.replace(/<!--\[-->\s*<button class="feedback-widget[\s\S]*?<!--\]-->/g, '');

    content = content.replace(/<a[^>]*href=["'][^"']*cdn-cgi\/l\/email-protection[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi, '$1');

    content = content.replace(/<div class="v-popper[^"]*">[\s\S]*?aria-label="([^"]+)"[\s\S]*?<!--\]-->\s*<\/div>/g, (match, label) => {
        return `<span class="resource-note" title="${label}" aria-label="${label}">ℹ️</span>`;
    });
    content = content.replace(/<div class="v-popper[^"]*">[\s\S]*?<!--\]-->\s*<\/div>/g, '');

    // Fix upstream scheme typos such as ttps://, htps://, htts://, htpps://
    content = content.replace(/href=(["'])(?:ttps|htps|htts|htpps):\/\//gi, 'href=$1https://');

    // Rewrite mirrored FMHY category links to local /resources/<slug>.html
    const slugPattern = [...mirroredSlugs].map(escapeRegExp).sort((a, b) => b.length - a.length).join('|');
    if (slugPattern) {
        content = content.replace(
            new RegExp(`href=(["'])/(${slugPattern})/?(?:#([^"']*))?\\1`, 'g'),
            (match, quote, topic, hash) => `href=${quote}/resources/${topic}.html${hash ? '#' + hash : ''}${quote}`
        );
    }

    // Rewrite remaining non-mirrored root-relative FMHY links (e.g. /unsafe, /startpage, /other/discord, /)
    content = content.replace(
        /href=(["'])(\/(?!\/|resources(?:\/|$))[^"']*)\1/g,
        (match, quote, relPath) => `href=${quote}https://fmhy.net${relPath}${quote}`
    );

    const h1Match = content.match(/<div class="space-y-2 not-prose">[\s\S]*?<\/div>/);
    if (h1Match) {
        content = content.replace(h1Match[0], `${h1Match[0]}<hr><hr><p><strong><a href="/resources/" target="_blank" rel="noreferrer">◄◄ Back to Wiki Index</a></strong></p><hr><hr>`);
    }

    return content;
}

function resolveCrossPageAnchors(content, pageIds, slug) {
    let healed = 0;
    let stripped = 0;
    const updated = content.replace(
        /href=(["'])\/resources\/([a-z0-9-]+)\.html#([^"']+)\1/gi,
        (match, quote, targetSlug, hash) => {
            const ids = pageIds.get(targetSlug);
            if (!ids) {
                return `href=${quote}https://fmhy.net/${targetSlug}#${hash}${quote}`;
            }
            if (ids.has(hash)) {
                return match;
            }
            const trimmed = hash.replace(/^-+|-+$/g, '');
            if (trimmed && ids.has(trimmed)) {
                healed++;
                return `href=${quote}/resources/${targetSlug}.html#${trimmed}${quote}`;
            }
            if (trimmed && ids.has(trimmed.toLowerCase())) {
                healed++;
                return `href=${quote}/resources/${targetSlug}.html#${trimmed.toLowerCase()}${quote}`;
            }
            stripped++;
            return `href=${quote}/resources/${targetSlug}.html${quote}`;
        }
    );
    if (healed || stripped) {
        console.log(`Normalized anchors in ${slug}.html: ${healed} healed, ${stripped} stale fragments stripped`);
    }
    return updated;
}

async function fetchPage(file, mirroredSlugs) {
    const slug = file.replace('.html', '');
    const url = `https://fmhy.net/${slug}`;
    console.log(`Fetching ${url}...`);

    let res;
    try {
        res = await fetch(url);
    } catch (e) {
        console.error(`Failed to fetch ${url}`, e);
        return null;
    }

    if (!res.ok) {
        console.error(`Status ${res.status} for ${url}`);
        return null;
    }

    const text = await res.text();

    const vpDocMatch = text.match(/<div[^>]*class="vp-doc[^>]*>/);
    if (!vpDocMatch) {
        console.log(`vp-doc not found in ${slug}`);
        return null;
    }

    const contentStart = vpDocMatch.index + vpDocMatch[0].length;
    const mainEndIdx = text.indexOf('</main>');
    if (mainEndIdx === -1) {
        console.log(`</main> not found in ${slug}`);
        return null;
    }

    let contentEnd = text.lastIndexOf('</div>', mainEndIdx);
    if (contentEnd !== -1) {
        contentEnd = text.lastIndexOf('</div>', contentEnd - 1);
    }
    if (contentEnd === -1 || contentEnd <= contentStart) {
        console.warn(`Could not locate valid content boundary in ${slug}`);
        return null;
    }

    const content = sanitizeContent(text.slice(contentStart, contentEnd), mirroredSlugs);
    const localFile = path.join(resourcesDir, file);
    const localContent = fs.readFileSync(localFile, 'utf8');
    const localStartIdx = localContent.indexOf(LOCAL_START_MARKER);
    const localEndIdx = localContent.indexOf('</main>');

    if (localStartIdx === -1 || localEndIdx === -1) {
        console.log(`Failed to find markers in local ${file}`);
        return null;
    }

    const localEndDiv = localContent.lastIndexOf('</div>', localEndIdx);
    return {
        file,
        slug,
        localFile,
        prefix: localContent.substring(0, localStartIdx + LOCAL_START_MARKER.length),
        suffix: localContent.substring(localEndDiv),
        content: content.trim(),
    };
}

async function run() {
    const files = fs.readdirSync(resourcesDir)
        .filter((f) => f.endsWith('.html') && !EXCLUDE.has(f))
        .sort();
    const mirroredSlugs = new Set(files.map((f) => f.replace('.html', '')));

    // Pass 1: fetch and sanitize all mirrored pages, collecting valid IDs from every page
    const fetchedPages = [];
    const pageIds = new Map();

    for (const file of files) {
        const slug = file.replace('.html', '');
        const page = await fetchPage(file, mirroredSlugs);
        if (page) {
            fetchedPages.push(page);
            pageIds.set(slug, collectElementIds(`${page.prefix}\n\n${page.content}\n        ${page.suffix}`));
        } else {
            const existing = fs.readFileSync(path.join(resourcesDir, file), 'utf8');
            pageIds.set(slug, collectElementIds(existing));
        }
    }

    // Pass 2: validate/heal cross-page /resources/<slug>.html#<hash> anchors and write files
    for (const page of fetchedPages) {
        const resolvedContent = resolveCrossPageAnchors(page.content, pageIds, page.slug);
        const newLocalContent = `${page.prefix}\n\n${resolvedContent}\n        ${page.suffix}`;
        fs.writeFileSync(page.localFile, newLocalContent);
        console.log(`Updated ${page.file}`);
    }
}

run();
