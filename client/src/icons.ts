export const ICONS = {
  summoner: {
    d: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="64" height="64" rx="8" fill="url(#healGrad)"/>
          <path d="M32 50C32 50 14 36 14 24C14 16 20 10 28 10C32 10 32 14 32 14C32 14 32 10 36 10C44 10 50 16 50 24C50 36 32 50 32 50Z" fill="#ffffff"/>
          <defs>
            <linearGradient id="healGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#1abc9c"/>
              <stop offset="100%" stop-color="#2ecc71"/>
            </linearGradient>
          </defs>
        </svg>`,
    f: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="64" height="64" rx="8" fill="url(#flashGrad)"/>
          <path d="M32 12L38 26L52 32L38 38L32 52L26 38L12 32L26 26Z" fill="#ffffff"/>
          <circle cx="18" cy="18" r="3" fill="#ffffff" opacity="0.8"/>
          <circle cx="46" cy="46" r="4" fill="#ffffff" opacity="0.8"/>
          <defs>
            <linearGradient id="flashGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#f1c40f"/>
              <stop offset="100%" stop-color="#f39c12"/>
            </linearGradient>
          </defs>
        </svg>`
  },
  knight: {
    passive: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="64" height="64" rx="50%" fill="url(#kPasGrad)"/>
          <path d="M32 14L46 22V36C46 46 32 52 32 52C32 52 18 46 18 36V22L32 14Z" fill="none" stroke="#ffffff" stroke-width="4" stroke-linejoin="round"/>
          <path d="M32 20L38 32L32 44L26 32Z" fill="#ffffff"/>
          <defs>
            <linearGradient id="kPasGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#34495e"/>
              <stop offset="100%" stop-color="#2c3e50"/>
            </linearGradient>
          </defs>
        </svg>`,
    q: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="64" height="64" rx="8" fill="url(#kQGrad)"/>
          <circle cx="32" cy="32" r="16" stroke="#ffffff" stroke-width="5" fill="none"/>
          <circle cx="32" cy="32" r="8" stroke="#ffffff" stroke-width="3" fill="none"/>
          <path d="M22 22C18 28 18 36 22 42M42 22C46 28 46 36 42 42" stroke="#ffffff" stroke-width="4" stroke-linecap="round"/>
          <defs>
            <linearGradient id="kQGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#e74c3c"/>
              <stop offset="100%" stop-color="#c0392b"/>
            </linearGradient>
          </defs>
        </svg>`,
    w: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="64" height="64" rx="8" fill="url(#kWGrad)"/>
          <path d="M32 14L48 22V36C48 46 32 52 32 52C32 52 16 46 16 36V22L32 14Z" fill="none" stroke="#ffffff" stroke-width="4"/>
          <path d="M24 30L30 36L42 24" stroke="#ffffff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
          <defs>
            <linearGradient id="kWGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#3498db"/>
              <stop offset="100%" stop-color="#2980b9"/>
            </linearGradient>
          </defs>
        </svg>`,
    e: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="64" height="64" rx="8" fill="url(#kEGrad)"/>
          <path d="M12 32H40M40 32L30 22M40 32L30 42" stroke="#ffffff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M16 22H28M12 42H24" stroke="#ffffff" stroke-width="3" stroke-opacity="0.6"/>
          <defs>
            <linearGradient id="kEGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#9b59b6"/>
              <stop offset="100%" stop-color="#8e44ad"/>
            </linearGradient>
          </defs>
        </svg>`,
    r: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="64" height="64" rx="8" fill="url(#kRGrad)"/>
          <path d="M32 10L48 18V32C48 44 32 50 32 50C32 50 16 44 16 32V18L32 10Z" fill="#ffffff" stroke="#f1c40f" stroke-width="3"/>
          <path d="M32 20L38 30L32 40L27 30Z" fill="#f1c40f"/>
          <defs>
            <linearGradient id="kRGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#f1c40f"/>
              <stop offset="100%" stop-color="#d35400"/>
            </linearGradient>
          </defs>
        </svg>`
  },
  ranger: {
    passive: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="64" height="64" rx="50%" fill="url(#rPasGrad)"/>
          <circle cx="32" cy="32" r="16" stroke="#ffffff" stroke-width="4"/>
          <path d="M32 8V20M32 44V56M8 32H20M44 32H56" stroke="#ffffff" stroke-width="3"/>
          <defs>
            <linearGradient id="rPasGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#16a085"/>
              <stop offset="100%" stop-color="#117a65"/>
            </linearGradient>
          </defs>
        </svg>`,
    q: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="64" height="64" rx="8" fill="url(#rQGrad)"/>
          <path d="M12 48L46 14M46 14H32M46 14V28" stroke="#ffffff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M12 52L20 44M16 48L24 40" stroke="#ffffff" stroke-width="3" stroke-opacity="0.7"/>
          <defs>
            <linearGradient id="rQGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#2ecc71"/>
              <stop offset="100%" stop-color="#27ae60"/>
            </linearGradient>
          </defs>
        </svg>`,
    w: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="64" height="64" rx="8" fill="url(#rWGrad)"/>
          <path d="M14 44L38 12M38 12H26M38 12V24" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
          <path d="M22 48L46 16M46 16H34M46 16V28" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
          <path d="M30 52L54 20M54 20H42M54 20V32" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
          <defs>
            <linearGradient id="rWGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#3498db"/>
              <stop offset="100%" stop-color="#1abc9c"/>
            </linearGradient>
          </defs>
        </svg>`,
    e: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="64" height="64" rx="8" fill="url(#rEGrad)"/>
          <path d="M10 20C20 20 30 10 32 8C34 10 44 20 54 20M32 8V56" stroke="#ffffff" stroke-width="4" stroke-linecap="round"/>
          <path d="M20 32H44" stroke="#ffffff" stroke-width="3"/>
          <defs>
            <linearGradient id="rEGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#9b59b6"/>
              <stop offset="100%" stop-color="#34495e"/>
            </linearGradient>
          </defs>
        </svg>`,
    r: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="64" height="64" rx="8" fill="url(#rRGrad)"/>
          <path d="M10 54L54 10M54 10H38M54 10V26" stroke="#00f2fe" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M18 46L24 52" stroke="#ffffff" stroke-width="4"/>
          <circle cx="54" cy="10" r="6" fill="#ffffff" opacity="0.6"/>
          <defs>
            <linearGradient id="rRGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#00c6ff"/>
              <stop offset="100%" stop-color="#0072ff"/>
            </linearGradient>
          </defs>
        </svg>`
  },
  windwalker: {
    passive: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="64" height="64" rx="50%" fill="url(#wPasGrad)"/>
          <path d="M16 32C16 32 24 24 32 32C40 40 48 32 48 32" stroke="#ffffff" stroke-width="4" stroke-linecap="round"/>
          <path d="M20 22C20 22 26 16 32 22C38 28 44 22 44 22" stroke="#ffffff" stroke-width="3" stroke-opacity="0.7" stroke-linecap="round"/>
          <path d="M20 42C20 42 26 36 32 42C38 48 44 42 44 42" stroke="#ffffff" stroke-width="3" stroke-opacity="0.7" stroke-linecap="round"/>
          <defs>
            <linearGradient id="wPasGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#00a8f3"/>
              <stop offset="100%" stop-color="#005580"/>
            </linearGradient>
          </defs>
        </svg>`,
    q: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="64" height="64" rx="8" fill="url(#wQGrad)"/>
          <path d="M12 52L52 12M52 12L40 16M52 12L48 24" stroke="#ffffff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M26 44C26 44 32 34 40 38" stroke="#00f2fe" stroke-width="3" stroke-linecap="round"/>
          <defs>
            <linearGradient id="wQGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#00f2fe"/>
              <stop offset="100%" stop-color="#005580"/>
            </linearGradient>
          </defs>
        </svg>`,
    w: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="64" height="64" rx="8" fill="url(#wWGrad)"/>
          <path d="M16 12C20 22 20 42 16 52M48 12C44 22 44 42 48 52" stroke="#00f2fe" stroke-width="4" stroke-linecap="round"/>
          <path d="M24 16C36 12 36 52 24 48" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
          <path d="M40 16C28 12 28 52 40 48" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
          <defs>
            <linearGradient id="wWGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#00f2fe"/>
              <stop offset="100%" stop-color="#0088cc"/>
            </linearGradient>
          </defs>
        </svg>`,
    e: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="64" height="64" rx="8" fill="url(#wEGrad)"/>
          <path d="M14 46L44 16M44 16H30M44 16V30" stroke="#ffffff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="20" cy="40" r="10" stroke="#00f2fe" stroke-width="3" stroke-dasharray="4 4"/>
          <defs>
            <linearGradient id="wEGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#34495e"/>
              <stop offset="100%" stop-color="#1abc9c"/>
            </linearGradient>
          </defs>
        </svg>`,
    r: `<svg width="100%" height="100%" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="64" height="64" rx="8" fill="url(#wRGrad)"/>
          <path d="M16 16C28 20 40 20 48 16M16 48C28 44 40 44 48 48" stroke="#ffffff" stroke-width="5" stroke-linecap="round"/>
          <path d="M20 32C32 20 32 44 44 32" stroke="#00f2fe" stroke-width="4" stroke-linecap="round"/>
          <defs>
            <linearGradient id="wRGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#d35400"/>
              <stop offset="100%" stop-color="#9b59b6"/>
            </linearGradient>
          </defs>
        </svg>`
  }
};
