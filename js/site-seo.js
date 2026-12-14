import { toAbsoluteUrl } from './site-content.js';

function setMetaAttribute(selector, attribute, value) {
    const element = document.querySelector(selector);
    if (element) {
        element.setAttribute(attribute, value);
    }
}

export function applyManagedPageMetadata(siteConfig, pageKey, overrides = {}) {
    const pageSeo = siteConfig.seo.pages[pageKey];
    if (!pageSeo) return;

    const title = overrides.title || pageSeo.title;
    const shareTitle = overrides.shareTitle || pageSeo.shareTitle || title;
    const description = overrides.description || pageSeo.description;
    const absoluteUrl = toAbsoluteUrl(siteConfig.site.siteUrl, overrides.path || pageSeo.path);
    const imagePath = overrides.imagePath || (pageKey === 'resume' ? siteConfig.profile.image.resumeOg : siteConfig.profile.image.og);
    const absoluteImage = toAbsoluteUrl(siteConfig.site.siteUrl, imagePath);

    document.title = title;
    setMetaAttribute('meta[name="description"]', 'content', description);
    setMetaAttribute('meta[name="author"]', 'content', siteConfig.profile.name);
    setMetaAttribute('meta[name="theme-color"]', 'content', siteConfig.site.themeColorLight);
    setMetaAttribute('link[rel="canonical"]', 'href', absoluteUrl);

    setMetaAttribute('meta[property="og:type"]', 'content', pageSeo.ogType || 'website');
    setMetaAttribute('meta[property="og:url"]', 'content', absoluteUrl);
    setMetaAttribute('meta[property="og:title"]', 'content', shareTitle);
    setMetaAttribute('meta[property="og:description"]', 'content', description);
    setMetaAttribute('meta[property="og:image"]', 'content', absoluteImage);
    setMetaAttribute('meta[property="og:image:type"]', 'content', 'image/png');
    setMetaAttribute('meta[property="og:image:width"]', 'content', '1200');
    setMetaAttribute('meta[property="og:image:height"]', 'content', '630');
    const imageAlt = overrides.imageAlt || siteConfig.profile.image.alt;
    setMetaAttribute('meta[property="og:image:alt"]', 'content', imageAlt);
    setMetaAttribute('meta[property="og:site_name"]', 'content', siteConfig.site.name);

    setMetaAttribute('meta[name="twitter:card"]', 'content', 'summary_large_image');
    setMetaAttribute('meta[name="twitter:url"]', 'content', absoluteUrl);
    setMetaAttribute('meta[name="twitter:title"]', 'content', shareTitle);
    setMetaAttribute('meta[name="twitter:description"]', 'content', description);
    setMetaAttribute('meta[name="twitter:image"]', 'content', absoluteImage);
    setMetaAttribute('meta[name="twitter:image:alt"]', 'content', imageAlt);
    setMetaAttribute('meta[name="twitter:creator"]', 'content', siteConfig.seo.twitterCreator || '');
}

export const HOME_FAQ_ITEMS = [
    {
        question: 'Who is Benedictus Richard Ricardo (dictuzz)?',
        answer: 'Benedictus Richard Ricardo, known online as dictuzz, is a Route-to-Market Analyst based in Bandung, Indonesia. He focuses on route-to-market planning, reporting automation, operational governance, and cross-functional workflow design.'
    },
    {
        question: 'What skills and tools does Benedictus Richard Ricardo specialize in?',
        answer: 'His core capabilities cover territory and coverage planning, KPI governance, SOP standardization, and reporting automation using SQL, Python, Microsoft Excel/VBA, Power BI, Looker Studio, and QGIS.'
    },
    {
        question: 'What measurable results has he delivered?',
        answer: 'Notable outcomes include a shared reporting workflow across finance, sales, and operations that saved 12+ hours per week, KPI governance for a 34-member council across 10 divisions, and live-event operations serving 1,000+ attendees.'
    },
    {
        question: 'Where can I view his resume, case studies, or get in touch?',
        answer: 'His full multilingual CV (English, Indonesian, and German) is available at dictuzz.me/resume/, selected case studies are hosted at dictuzz.me/portfolio/, and direct inquiries can be sent to contact@dictuzz.me or via LinkedIn.'
    }
];

export function getCanonicalProfileUrls(siteConfig) {
    const excludedIds = new Set(['discord']);
    return (siteConfig.socials || [])
        .filter((entry) => entry?.url && !excludedIds.has(entry.id))
        .map((entry) => entry.url);
}

export function buildHomeStructuredData(siteConfig) {
    const homeUrl = toAbsoluteUrl(siteConfig.site.siteUrl, '/');
    const personId = `${homeUrl}#person`;
    const websiteId = `${homeUrl}#website`;

    const person = {
        '@context': 'https://schema.org',
        '@type': 'Person',
        '@id': personId,
        name: siteConfig.profile.name,
        alternateName: [siteConfig.profile.handle, `${siteConfig.profile.name} ${siteConfig.profile.handle}`],
        jobTitle: siteConfig.profile.title,
        description: siteConfig.profile.longDescription,
        url: homeUrl,
        image: toAbsoluteUrl(siteConfig.site.siteUrl, siteConfig.profile.image.portrait),
        email: siteConfig.contact.email,
        nationality: 'Indonesian',
        address: {
            '@type': 'PostalAddress',
            addressLocality: siteConfig.profile.location.city,
            addressCountry: siteConfig.profile.location.countryCode
        },
        sameAs: getCanonicalProfileUrls(siteConfig),
        knowsAbout: siteConfig.profile.knowsAbout
    };

    if (siteConfig.profile.alumniOf?.name) {
        person.alumniOf = {
            '@type': 'CollegeOrUniversity',
            name: siteConfig.profile.alumniOf.name,
            url: siteConfig.profile.alumniOf.url
        };
    }

    return [
        person,
        {
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            '@id': websiteId,
            name: siteConfig.site.name,
            alternateName: siteConfig.profile.name,
            url: homeUrl,
            publisher: {
                '@id': personId
            }
        },
        {
            '@context': 'https://schema.org',
            '@type': 'ProfilePage',
            '@id': `${homeUrl}#profile`,
            url: homeUrl,
            name: `${siteConfig.profile.name} (${siteConfig.profile.handle})`,
            description: siteConfig.seo.pages.home.description,
            mainEntity: {
                '@id': personId
            },
            isPartOf: {
                '@id': websiteId
            }
        },
        {
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            '@id': `${homeUrl}#faq`,
            url: homeUrl,
            isPartOf: {
                '@id': websiteId
            },
            mainEntity: HOME_FAQ_ITEMS.map((item) => ({
                '@type': 'Question',
                name: item.question,
                acceptedAnswer: {
                    '@type': 'Answer',
                    text: item.answer
                }
            }))
        }
    ];
}

export function applyStructuredData(scriptId, value) {
    const script = document.getElementById(scriptId);
    if (!script) return;
    script.textContent = JSON.stringify(value, null, 2);
}
