import {
  NOTICES_DATA,
  ABOUT_DATA,
  VISION_DATA,
  LEADERSHIP_DATA,
  SUPPORT_SLIDES_DATA,
  INCUBATIONS_DATA,
  TALKS_DATA,
  EVENTS_DATA,
  GALLERY_IMAGES_DATA,
  FACULTY_TEAM_DATA,
  STUDENT_TEAM_DATA,
  OFFICE_BEARERS_DATA,
  FAQ_DATA,
  NAV_LINKS,
  SOCIAL_LINKS,
  EXTERNAL_LINKS,
} from '@/constants';

// Data service layer providing live API accessors with static constant fallbacks.

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/+$/, '');

async function fetchPublicSection(section, fallback) {
  if (!API_BASE_URL) return fallback;
  try {
    const res = await fetch(`${API_BASE_URL}/public/${section}`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) return fallback;
    const data = await res.json();
    if (Array.isArray(data?.items) && data.items.length > 0) {
      return data.items;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export async function getNotices() {
  return fetchPublicSection('notices', NOTICES_DATA);
}

export async function getAboutContent() {
  return ABOUT_DATA;
}

export async function getVisionContent() {
  return VISION_DATA;
}

export async function getLeadershipMessages() {
  return LEADERSHIP_DATA;
}

export async function getSupportSlides() {
  return SUPPORT_SLIDES_DATA;
}

export async function getIncubations() {
  return fetchPublicSection('incubations', INCUBATIONS_DATA);
}

export async function getTalks() {
  return fetchPublicSection('talks', TALKS_DATA);
}

export async function getEvents() {
  return fetchPublicSection('events', EVENTS_DATA);
}

export async function getEventById(id) {
  if (API_BASE_URL && id) {
    try {
      const res = await fetch(`${API_BASE_URL}/public/events/${encodeURIComponent(id)}`, {
        next: { revalidate: 60 },
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.item) return data.item;
      }
    } catch {
      // Fallback to static constants below
    }
  }
  return EVENTS_DATA.find((e) => e.id === id) || null;
}

export async function getGalleryImages() {
  return fetchPublicSection('gallery', GALLERY_IMAGES_DATA);
}

export async function getFacultyTeam() {
  return FACULTY_TEAM_DATA;
}

export async function getStudentTeam() {
  return STUDENT_TEAM_DATA;
}

export async function getOfficeBearers() {
  return OFFICE_BEARERS_DATA;
}

export async function getFaqs() {
  return fetchPublicSection('faqs', FAQ_DATA);
}

export async function getNavLinks() {
  return NAV_LINKS;
}

export async function getSocialLinks() {
  return SOCIAL_LINKS;
}

export async function getExternalLinks() {
  return EXTERNAL_LINKS;
}
