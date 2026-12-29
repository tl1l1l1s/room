export const portfolio = { sidebar: 'Sidebar', favorites: 'Favorites', projects: 'Projects', tags: 'Tags', all: 'All', back: 'Back', forward: 'Forward', columns: 'Column view', gallery: 'Gallery view', views: 'View',
    language: 'Language', korean: 'Korean', english: 'English', theme: 'Appearance', light: 'Light mode', dark: 'Dark mode', loading: 'Loading', failed: 'Could not load the projects.', retry: 'Try again', missing: 'Project not found.',
    info: 'Information', period: 'Period', team: 'Team', role: 'Role', stack: 'Stack', screens: 'Screens', demo: 'Demo video', watch: 'Watch video', youtube: 'Watch on YouTube', detail: 'Details',
    overview: 'Overview', tech: 'Technical contributions', media: 'Screens and demo', results: 'Key contributions', award: 'Award', copy: 'Copy link', copied: 'Copied', copyFail: 'Could not copy',
    folder: 'Folder', doc: 'Document', video: 'Video', link: 'Web location', image: 'Image', done: 'Done', close: 'Close', prevShot: 'Previous screen', nextShot: 'Next screen', quick: 'Quick Look', screen: 'Screen', path: 'Location',
    zoom: 'Zoom', zoomIn: 'Zoom in', zoomOut: 'Zoom out', zoomReset: 'Reset',
    files: (t: string) => 'Items in ' + t, count: (n: number) => 'Folder, ' + n + (n === 1 ? ' item' : ' items'), openFolder: (n: number) => 'Open folder, ' + n + (n === 1 ? ' item' : ' items'),
    nth: (t: string, n: number, i: number) => t + ', screen ' + (i + 1) + ' of ' + n };
