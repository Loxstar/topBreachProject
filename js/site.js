// Shared script for every page (index.html and tour.html).
// Each block first checks that its elements exist on the current page,
// so one file works everywhere.

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const canHover = window.matchMedia('(hover: hover)').matches; // false on most phones

// ---------- Easter egg: type "breach", or tap the logo 5 times ----------
(function () {
    const overlay = document.getElementById('clancy-easter-egg');
    if (!overlay) return;

    const closeBtn = overlay.querySelector('.easter-close-btn');
    const secretCode = 'breach';
    let inputSequence = '';
    let lastFocused = null;

    function openOverlay() {
        lastFocused = document.activeElement;
        overlay.classList.remove('hidden');
        closeBtn.focus(); // so keyboard users land inside the dialog
    }

    function closeOverlay() {
        overlay.classList.add('hidden');
        if (lastFocused) lastFocused.focus(); // put focus back where it was
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !overlay.classList.contains('hidden')) {
            closeOverlay();
            return;
        }

        // Ignore letters typed into form fields (e.g. the tour sign-up form)
        if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
        if (e.key.length !== 1) return;

        // Keep only the last 6 characters typed
        inputSequence = (inputSequence + e.key.toLowerCase()).slice(-secretCode.length);

        if (inputSequence === secretCode) {
            openOverlay();
            inputSequence = '';
        }
    });

    // Phones have no keyboard: 5 taps on the logo within 2.5 seconds opens it
    const logo = document.querySelector('.icon');
    if (logo) {
        let taps = [];
        logo.addEventListener('click', () => {
            const now = Date.now();
            taps = taps.filter((t) => now - t < 2500);
            taps.push(now);
            if (taps.length >= 5) {
                taps = [];
                openOverlay();
            }
        });
    }

    closeBtn.addEventListener('click', closeOverlay);

    // Clicking the dark backdrop (outside the letter) also closes it
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeOverlay();
    });
})();

// ---------- Home page: album covers cycle when hovering the logo ----------
(function () {
    // Skip on touch screens (no mouseleave to stop it) and for reduced-motion users
    if (reduceMotion || !canHover) return;

    document.querySelectorAll('.glitch-container').forEach((container) => {
        const img = container.querySelector('.glitch-img');
        if (!img) return;

        const originalSrc = img.getAttribute('src');
        const extraImages = (img.dataset.images || '')
            .split(',')
            .map((src) => src.trim())
            .filter(Boolean);
        const allImages = [originalSrc, ...extraImages];
        if (allImages.length <= 1) return;

        // Preload every cover so the first cycle doesn't flicker
        allImages.forEach((src) => {
            const preload = new Image();
            preload.src = src;
        });

        let cycleInterval = null;
        let currentIndex = 0;

        container.addEventListener('mouseenter', () => {
            clearInterval(cycleInterval);
            // 350ms = under 3 changes per second (the accessibility limit for flashing)
            cycleInterval = setInterval(() => {
                currentIndex = (currentIndex + 1) % allImages.length;
                img.src = allImages[currentIndex];
            }, 350);
        });

        container.addEventListener('mouseleave', () => {
            clearInterval(cycleInterval);
            img.src = originalSrc;
            currentIndex = 0;
        });
    });
})();

// ---------- Home page: timeline reveal, era colors, progress line ----------
(function () {
    const timeline = document.querySelector('.timeline-container');
    if (!timeline) return;

    const items = timeline.querySelectorAll('.timeline-item');
    const progress = timeline.querySelector('.timeline-progress');

    // Older browsers without IntersectionObserver: just show everything
    if (!('IntersectionObserver' in window)) {
        items.forEach((item) => item.classList.add('is-visible'));
        return;
    }

    // 1. Slide each card in the first time it scrolls into view
    const revealObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                entry.target.classList.add('is-visible');
                revealObserver.unobserve(entry.target); // only animate once
            }
        });
    }, { threshold: 0.15 });

    // 2. Whichever album crosses the middle of the screen becomes "active",
    //    and its color becomes the timeline's --era-color
    const eraObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            items.forEach((item) => item.classList.remove('is-active'));
            entry.target.classList.add('is-active');
            const color = getComputedStyle(entry.target).getPropertyValue('--item-color').trim();
            if (color) timeline.style.setProperty('--era-color', color);
        });
    }, { rootMargin: '-50% 0px -50% 0px' }); // a 0px-tall line across the middle

    items.forEach((item) => {
        revealObserver.observe(item);
        eraObserver.observe(item);
    });

    // 3. Fill the line down to the middle of the screen
    if (!progress) return;
    let ticking = false;

    function updateProgress() {
        const rect = timeline.getBoundingClientRect();
        const middle = window.innerHeight / 2;
        const filled = Math.min(Math.max((middle - rect.top) / rect.height, 0), 1);
        progress.style.height = (filled * 100) + '%';
        ticking = false;
    }

    window.addEventListener('scroll', () => {
        if (!ticking) {
            ticking = true;
            requestAnimationFrame(updateProgress); // at most once per frame
        }
    }, { passive: true });
    updateProgress();
})();

// ---------- Home page: Spotify player drives the visualizer ----------
(function () {
    const holder = document.getElementById('spotify-player');
    const wrapper = document.querySelector('.visualizer-wrapper');
    if (!holder || !wrapper) return;

    const statusText = wrapper.querySelector('.status-text');
    const uri = holder.dataset.uri; // e.g. spotify:track:ID
    const trackId = uri.split(':').pop();
    let done = false;

    function setPlaying(isPlaying) {
        wrapper.classList.toggle('is-playing', isPlaying);
        if (statusText) {
            statusText.textContent = isPlaying
                ? 'INTERCEPTING FEED: "THE CONTRACT"'
                : 'SIGNAL IDLE · PRESS PLAY TO INTERCEPT "THE CONTRACT"';
        }
    }

    // Plan B: if Spotify's controller script can't load, use a plain embed.
    // (The bars won't react to playback in that case.)
    function useBasicEmbed() {
        if (done) return;
        done = true;
        holder.innerHTML = '<iframe src="https://open.spotify.com/embed/track/' + trackId +
            '" height="152" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"' +
            ' loading="lazy" title="The Contract on Spotify"></iframe>';
    }

    // Plan A: Spotify's iFrame API tells us when the song plays or pauses
    window.onSpotifyIframeApiReady = (IFrameAPI) => {
        if (done) return;
        done = true;
        IFrameAPI.createController(holder, { uri: uri, width: '100%', height: 152 }, (controller) => {
            controller.addListener('playback_update', (e) => {
                setPlaying(!e.data.isPaused && !e.data.isBuffering);
            });
        });
    };

    const script = document.createElement('script');
    script.src = 'https://open.spotify.com/embed/iframe-api/v1';
    script.async = true;
    script.onerror = useBasicEmbed;
    document.body.appendChild(script);
    setTimeout(useBasicEmbed, 6000); // slow network fallback
})();

// ---------- Tour page: pause the hero video for reduced-motion users ----------
(function () {
    const heroVideo = document.querySelector('.hero-video-bg');
    if (heroVideo && reduceMotion) {
        heroVideo.removeAttribute('autoplay');
        heroVideo.pause();
    }
})();

// ---------- Tour page: tap / Enter swaps the gallery photo ----------
(function () {
    document.querySelectorAll('.gallery-card[role="button"]').forEach((card) => {
        function toggle() {
            const on = card.classList.toggle('show-alt');
            card.setAttribute('aria-pressed', String(on));
        }
        card.addEventListener('click', toggle);
        card.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault(); // stop Space from scrolling the page
                toggle();
            }
        });
    });
})();

// ---------- Tour page: mark shows that have already happened ----------
(function () {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    document.querySelectorAll('.ticket-row[data-date]').forEach((row) => {
        // data-date is YYYY-MM-DD; a show counts as past the day after it happens
        const showDay = new Date(row.dataset.date + 'T00:00:00');
        if (showDay < today) {
            row.classList.add('past');
            const cell = row.querySelector('.action-cell');
            if (cell) cell.innerHTML = '<span class="ticket-btn ended">TRANSMISSION ENDED</span>';
        }
    });
})();

// ---------- Tour page: sign-up form ----------
(function () {
    const form = document.querySelector('.vip-terminal-form');
    const successScreen = document.getElementById('form-success-screen');
    if (!form || !successScreen) return;

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        // NOTE: nothing is actually sent or saved yet. Connect this to a
        // mailing-list service (Mailchimp, Formspree, etc.) before going live.
        form.hidden = true;
        successScreen.classList.remove('hidden');
        successScreen.focus();
    });
})();
