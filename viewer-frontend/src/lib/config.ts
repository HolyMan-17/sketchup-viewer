export const STUDIO_NAME =
  import.meta.env.VITE_STUDIO_NAME?.trim() || 'Luis Carballo - Carpinteria';

export const STUDIO_WHATSAPP_PHONE =
  import.meta.env.VITE_STUDIO_WHATSAPP?.trim() || '+58414666703';

export const IS_PROTOTYPE_MODE = import.meta.env.VITE_API_MODE !== 'http';

export const CLERK_PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY?.trim() || '';
