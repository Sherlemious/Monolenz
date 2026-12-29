import posthog from 'posthog-js';

/**
 * Addresses can hold secrets (reset and confirmation tokens) or a private resume link, and
 * neither belongs in analytics.
 */
export const cleanUrl = (url: string) => url.replace(/[?#].*$/, '').replace(/(\/r\/)[^/]+/, '$1…');

const URL_PROPERTIES = ['$current_url', '$pathname', '$referrer', '$initial_current_url', '$initial_referrer'];

export const initPostHog = () => {
  if (typeof window === 'undefined') {
    return;
  }

  // Check if already initialized
  if (posthog.__loaded) {
    return;
  }

  const apiKey = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  const apiHost = process.env.NEXT_PUBLIC_POSTHOG_HOST;

  if (!apiKey || apiKey === 'your_posthog_project_api_key') {
    return;
  }

  try {
    posthog.init(apiKey, {
      api_host: apiHost || 'https://us.i.posthog.com',
      ui_host: 'https://us.posthog.com',
      person_profiles: 'identified_only',
      capture_pageview: false, // We'll handle this manually in Next.js
      capture_pageleave: true,
      disable_session_recording: true,
      // Nothing is kept on the visitor's device, so there is nothing to ask consent for.
      persistence: 'memory',
      autocapture: false,
      before_send: (event) => {
        for (const properties of [event?.properties, event?.$set, event?.$set_once]) {
          for (const key of URL_PROPERTIES) {
            if (typeof properties?.[key] === 'string') properties[key] = cleanUrl(properties[key]);
          }
        }
        return event;
      },
      respect_dnt: true,
      loaded: (posthog) => {
        if (process.env.NODE_ENV === 'development') {
          posthog.debug();
        }
        // Dispatch custom event when PostHog is loaded
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('posthog-loaded'));
        }
      },
    });
  } catch (error) {
    // Silently fail - PostHog is not critical
    if (process.env.NODE_ENV === 'development') {
      console.warn('PostHog initialization failed:', error);
    }
  }
};

// Only export posthog for client-side usage
export const getPostHog = () => {
  if (typeof window === 'undefined') {
    return null;
  }
  return posthog;
};
