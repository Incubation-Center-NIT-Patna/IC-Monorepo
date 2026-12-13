import { z } from "zod";
import sanitizeHtml from "sanitize-html";
import { prisma } from "@repo/database";
import { getKolkataDateString } from "../../lib/date";
import { resolveUserRole } from "../../middleware/activity-logger";

const RICH_TEXT_FIELDS = ["description", "answer", "content", "eligibility", "message"] as const;

const SANITIZE_HTML_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ["b", "i", "u", "a", "ul", "ol", "li", "p", "br", "h4", "mark", "strong", "em"],
  allowedAttributes: {
    a: ["href", "target", "rel"],
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowedSchemesAppliedToAttributes: ["href"],
  transformTags: {
    a: (tagName, attribs) => ({
      tagName,
      attribs: {
        ...attribs,
        rel: "noopener noreferrer",
      },
    }),
  },
};

function sanitizeRichTextFields(data: Record<string, any>): any {
  const sanitized = { ...data };
  for (const field of RICH_TEXT_FIELDS) {
    if (typeof sanitized[field] === "string") {
      sanitized[field] = sanitizeHtml(sanitized[field], SANITIZE_HTML_OPTIONS);
    }
  }
  return sanitized;
}

export interface ActorInfo {
  id: string;
  name?: string | null;
  role?: string | null;
  email?: string | null;
}

const safeUrl = z
  .string()
  .trim()
  .refine(
    (v) =>
      v === "" ||
      v === "#" ||
      v.startsWith("https://") ||
      v.startsWith("http://") ||
      v.startsWith("/"),
    { message: "URL must start with https://, http://, /, or #" },
  );

const sectionCreateSchemas: Record<string, z.ZodType<any>> = {
  notices: z.object({
    title: z.string().min(1, "Title is required").max(300).trim(),
    tag: z.string().min(1).max(80).trim().default("General Notice"),
    date: z.string().min(1).max(60).trim(),
    active: z.boolean().default(true),
    priority: z.string().max(40).trim().default("Normal"),
    link: safeUrl.optional().nullable(),
    description: z.string().max(5000).optional().nullable(),
  }),
  incubations: z.object({
    name: z.string().min(1).max(200).trim(),
    founder: z.string().min(1).max(200).trim(),
    sector: z.string().min(1).max(120).trim(),
    status: z.string().max(60).trim().default("Incubated"),
    funding: z.string().max(120).trim().optional().nullable(),
    website: safeUrl.optional().nullable(),
    image: safeUrl.optional().nullable(),
    description: z.string().max(5000).optional().nullable(),
    order: z.coerce.number().int().default(0),
  }),
  events: z.object({
    title: z.string().min(1).max(250).trim(),
    tagline: z.string().max(300).trim().optional().nullable(),
    category: z.string().max(80).trim().default("Flagship Event"),
    date: z.string().min(1).max(60).trim(),
    startDate: z.string().max(60).trim().optional().nullable(),
    endDate: z.string().max(60).trim().optional().nullable(),
    time: z.string().max(120).trim().optional().nullable(),
    venue: z.string().max(250).trim().optional().nullable(),
    mode: z.string().max(60).trim().default("In-Person"),
    status: z.string().max(60).trim().default("Upcoming"),
    registrationLink: safeUrl.optional().nullable(),
    image: safeUrl.optional().nullable(),
    description: z.string().max(10000).optional().nullable(),
    eligibility: z.string().max(2000).trim().optional().nullable(),
    highlights: z.array(z.string().max(500).trim()).optional().nullable(),
    speakers: z
      .array(
        z.object({
          name: z.string().min(1).max(150).trim(),
          role: z.string().max(200).trim().default(""),
        }),
      )
      .optional()
      .nullable(),
    sponsors: z
      .array(
        z.object({
          name: z.string().min(1).max(150).trim(),
          tier: z.string().max(100).trim().optional().default("Partner"),
          logoUrl: safeUrl.optional().nullable(),
          website: safeUrl.optional().nullable(),
        }),
      )
      .optional()
      .nullable(),
  }),
  team: z.object({
    name: z.string().min(1).max(150).trim(),
    category: z.string().max(60).trim().default("faculty"),
    post: z.string().min(1).max(150).trim(),
    email: z.string().email().optional().nullable().or(z.literal("")),
    department: z.string().max(150).trim().optional().nullable(),
    image: safeUrl.optional().nullable(),
    about: z.string().max(3000).optional().nullable(),
    order: z.coerce.number().int().default(0),
  }),
  gallery: z.object({
    title: z.string().min(1).max(200).trim(),
    category: z.string().max(80).trim().default("Events"),
    url: safeUrl.refine((v) => v.length > 0, { message: "Image URL is required" }),
    date: z.string().max(60).trim().optional().nullable(),
  }),
  faqs: z.object({
    question: z.string().min(1).max(500).trim(),
    category: z.string().max(80).trim().default("General"),
    answer: z.string().min(1).max(5000).trim(),
    order: z.coerce.number().int().default(0),
  }),
  talks: z.object({
    name: z.string().min(1).max(150).trim(),
    role: z.string().min(1).max(200).trim(),
    photo: safeUrl.optional().nullable(),
    content: z.string().min(1).max(8000).trim(),
    order: z.coerce.number().int().default(0),
  }),
  queries: z.object({
    name: z.string().min(1).max(150).trim(),
    email: z.string().email(),
    phone: z.string().max(30).trim().optional().nullable(),
    domain: z.string().max(120).trim().optional().nullable(),
    stage: z.string().max(80).trim().optional().nullable(),
    message: z.string().min(1).max(5000).trim(),
    status: z.enum(["New", "Contacted", "Reviewed", "Archived"]).default("New"),
    reply: z.string().max(5000).optional().nullable(),
  }),
};

function validateSectionPayload(section: string, rawData: any, isUpdate = false) {
  const schema = sectionCreateSchemas[section];
  if (!schema) {
    throw new Error(`Unknown CMS section: ${section}`);
  }
  const effectiveSchema = isUpdate ? (schema as z.ZodObject<any>).partial() : schema;
  const parsed = effectiveSchema.safeParse(rawData);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new Error(
      firstIssue
        ? `${firstIssue.path.join(".") || "Payload"}: ${firstIssue.message}`
        : "Invalid CMS payload",
    );
  }
  if (isUpdate && rawData && typeof rawData === "object") {
    return Object.fromEntries(
      Object.entries(parsed.data).filter(([key]) =>
        Object.prototype.hasOwnProperty.call(rawData, key),
      ),
    );
  }
  return parsed.data;
}

const CMS_CATEGORY_LABELS: Record<string, string> = {
  notices: "Notices",
  incubations: "Startups",
  events: "Events",
  talks: "Talks",
  team: "Teams",
  gallery: "Gallery",
  faqs: "FAQs",
  queries: "Queries",
};

const SECTION_LABELS: Record<string, string> = {
  notices: "Notice",
  incubations: "Startup",
  events: "Event",
  talks: "Talk",
  team: "Team Member",
  gallery: "Gallery Item",
  faqs: "FAQ",
  queries: "Inquiry",
};

function getCmsCategory(section: string): string {
  return CMS_CATEGORY_LABELS[section] || section.charAt(0).toUpperCase() + section.slice(1);
}

export const cmsService = {
  // 1. Generic Section Operations
  async getItems(
    section: string,
    query: { tag?: string; category?: string; status?: string; active?: boolean; limit?: number | string } = {},
  ) {
    switch (section) {
      case "notices": {
        const items = await prisma.cmsNotice.findMany({
          where: {
            ...(query.tag ? { tag: query.tag } : {}),
            ...(query.active !== undefined ? { active: query.active } : {}),
          },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            title: true,
            tag: true,
            date: true,
            active: true,
            priority: true,
            link: true,
            description: true,
            createdAt: true,
          },
        });
        if (query.active === true) {
          const todayStr = getKolkataDateString();
          return items.filter((n) => !n.date || n.date.slice(0, 10) <= todayStr);
        }
        return items;
      }

      case "incubations":
        return prisma.cmsIncubation.findMany({
          where: {
            ...(query.status ? { status: query.status } : {}),
          },
          orderBy: { order: "asc" },
          select: {
            id: true,
            name: true,
            founder: true,
            sector: true,
            status: true,
            funding: true,
            website: true,
            image: true,
            description: true,
            order: true,
            createdAt: true,
          },
        });

      case "events":
        return prisma.cmsEvent.findMany({
          where: {
            ...(query.status ? { status: query.status } : {}),
            ...(query.category ? { category: query.category } : {}),
          },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            title: true,
            tagline: true,
            category: true,
            date: true,
            startDate: true,
            endDate: true,
            time: true,
            venue: true,
            mode: true,
            status: true,
            registrationLink: true,
            image: true,
            description: true,
            eligibility: true,
            highlights: true,
            speakers: true,
            sponsors: true,
            createdAt: true,
          },
        });

      case "team":
        return prisma.cmsTeamMember.findMany({
          where: {
            ...(query.category ? { category: query.category } : {}),
          },
          orderBy: { order: "asc" },
          select: {
            id: true,
            name: true,
            category: true,
            post: true,
            email: true,
            department: true,
            image: true,
            about: true,
            order: true,
            createdAt: true,
          },
        });

      case "gallery":
        return prisma.cmsGalleryItem.findMany({
          where: {
            ...(query.category ? { category: query.category } : {}),
          },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            title: true,
            category: true,
            url: true,
            date: true,
            createdAt: true,
          },
        });

      case "faqs":
        return prisma.cmsFaq.findMany({
          where: {
            ...(query.category ? { category: query.category } : {}),
          },
          orderBy: { order: "asc" },
          select: {
            id: true,
            question: true,
            category: true,
            answer: true,
            order: true,
            createdAt: true,
          },
        });

      case "talks":
        return prisma.cmsTalk.findMany({
          orderBy: { order: "asc" },
          select: {
            id: true,
            name: true,
            role: true,
            photo: true,
            content: true,
            order: true,
            createdAt: true,
          },
        });

      case "queries": {
        const parsedLimit = query.limit !== undefined ? parseInt(String(query.limit), 10) : NaN;
        const take = Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 100) : undefined;
        return prisma.cmsQuery.findMany({
          where: {
            ...(query.status ? { status: query.status } : {}),
          },
          orderBy: { createdAt: "desc" },
          ...(take ? { take } : {}),
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            domain: true,
            stage: true,
            message: true,
            status: true,
            reply: true,
            repliedAt: true,
            submittedAt: true,
            createdAt: true,
          },
        });
      }

      default:
        throw new Error(`Unknown CMS section: ${section}`);
    }
  },

  async getItemById(section: string, id: string) {
    switch (section) {
      case "notices":
        return prisma.cmsNotice.findUnique({ where: { id } });
      case "incubations":
        return prisma.cmsIncubation.findUnique({ where: { id } });
      case "events":
        return prisma.cmsEvent.findUnique({ where: { id } });
      case "team":
        return prisma.cmsTeamMember.findUnique({ where: { id } });
      case "gallery":
        return prisma.cmsGalleryItem.findUnique({ where: { id } });
      case "faqs":
        return prisma.cmsFaq.findUnique({ where: { id } });
      case "talks":
        return prisma.cmsTalk.findUnique({ where: { id } });
      case "queries":
        return prisma.cmsQuery.findUnique({ where: { id } });
      default:
        throw new Error(`Unknown CMS section: ${section}`);
    }
  },

  async createItem(section: string, rawData: any, actor: ActorInfo) {
    const data = sanitizeRichTextFields(validateSectionPayload(section, rawData, false));
    let created: any;
    let label = "";

    switch (section) {
      case "notices":
        created = await prisma.cmsNotice.create({ data });
        label = `Notice: ${created.title}`;
        break;
      case "incubations":
        created = await prisma.cmsIncubation.create({ data });
        label = `Startup: ${created.name}`;
        break;
      case "events":
        created = await prisma.cmsEvent.create({ data });
        label = `Event: ${created.title}`;
        break;
      case "team":
        created = await prisma.cmsTeamMember.create({ data });
        label = `Team Member: ${created.name}`;
        break;
      case "gallery":
        created = await prisma.cmsGalleryItem.create({ data });
        label = `Gallery Item: ${created.title}`;
        break;
      case "faqs":
        created = await prisma.cmsFaq.create({ data });
        label = `FAQ: ${created.question.slice(0, 30)}`;
        break;
      case "talks":
        created = await prisma.cmsTalk.create({ data });
        label = `Talk: ${created.name}`;
        break;
      case "queries":
        created = await prisma.cmsQuery.create({ data });
        label = `Inquiry: ${created.name}`;
        break;
      default:
        throw new Error(`Unknown CMS section: ${section}`);
    }

    const userRole = await resolveUserRole(actor.id);
    await prisma.systemActivityLog.create({
      data: {
        userId: actor.id,
        userName: actor.name || actor.email || "Administrator",
        userRole,
        action: `Added ${label}`,
        category: getCmsCategory(section),
        type: "cms-update",
        status: "Created",
        details: { section, itemId: created.id, added: data },
      },
    });

    return created;
  },

  async updateItem(section: string, id: string, rawData: any, actor: ActorInfo) {
    const data = sanitizeRichTextFields(validateSectionPayload(section, rawData, true));
    let updated: any;
    let label = "";

    switch (section) {
      case "notices":
        updated = await prisma.cmsNotice.update({ where: { id }, data });
        label = `Notice: ${updated.title}`;
        break;
      case "incubations":
        updated = await prisma.cmsIncubation.update({ where: { id }, data });
        label = `Startup: ${updated.name}`;
        break;
      case "events":
        updated = await prisma.cmsEvent.update({ where: { id }, data });
        label = `Event: ${updated.title}`;
        break;
      case "team":
        updated = await prisma.cmsTeamMember.update({ where: { id }, data });
        label = `Team Member: ${updated.name}`;
        break;
      case "gallery":
        updated = await prisma.cmsGalleryItem.update({ where: { id }, data });
        label = `Gallery Item: ${updated.title}`;
        break;
      case "faqs":
        updated = await prisma.cmsFaq.update({ where: { id }, data });
        label = `FAQ: ${updated.question.slice(0, 30)}`;
        break;
      case "talks":
        updated = await prisma.cmsTalk.update({ where: { id }, data });
        label = `Talk: ${updated.name}`;
        break;
      case "queries":
        updated = await prisma.cmsQuery.update({
          where: { id },
          data: {
            ...data,
            ...(data.reply !== undefined ? { repliedAt: new Date() } : {}),
          },
        });
        label = `Inquiry: ${updated.name}`;
        break;
      default:
        throw new Error(`Unknown CMS section: ${section}`);
    }

    const userRole = await resolveUserRole(actor.id);
    await prisma.systemActivityLog.create({
      data: {
        userId: actor.id,
        userName: actor.name || actor.email || "Administrator",
        userRole,
        action: `Updated ${label}`,
        category: getCmsCategory(section),
        type: "cms-update",
        status: "Updated",
        details: { section, itemId: id, updatedFields: Object.keys(data), newState: data },
      },
    });

    return updated;
  },

  async deleteItem(section: string, id: string, actor: ActorInfo) {
    let deleted: any;

    switch (section) {
      case "notices":
        deleted = await prisma.cmsNotice.delete({ where: { id } });
        break;
      case "incubations":
        deleted = await prisma.cmsIncubation.delete({ where: { id } });
        break;
      case "events":
        deleted = await prisma.cmsEvent.delete({ where: { id } });
        break;
      case "team":
        deleted = await prisma.cmsTeamMember.delete({ where: { id } });
        break;
      case "gallery":
        deleted = await prisma.cmsGalleryItem.delete({ where: { id } });
        break;
      case "faqs":
        deleted = await prisma.cmsFaq.delete({ where: { id } });
        break;
      case "talks":
        deleted = await prisma.cmsTalk.delete({ where: { id } });
        break;
      case "queries":
        deleted = await prisma.cmsQuery.delete({ where: { id } });
        break;
      default:
        throw new Error(`Unknown CMS section: ${section}`);
    }

    const deletedLabel =
      deleted?.title ||
      deleted?.name ||
      (deleted?.question ? deleted.question.slice(0, 40) : null) ||
      id;

    const userRole = await resolveUserRole(actor.id);
    await prisma.systemActivityLog.create({
      data: {
        userId: actor.id,
        userName: actor.name || actor.email || "Administrator",
        userRole,
        action: `Deleted ${SECTION_LABELS[section] || getCmsCategory(section)}: ${deletedLabel}`,
        category: getCmsCategory(section),
        type: "cms-update",
        status: "Deleted",
        details: { section, itemId: id, deletedLabel },
      },
    });

    return deleted;
  },

  // 2. Dynamic Categories
  async getCategories(moduleName: string) {
    const categories = await prisma.cmsCategory.findMany({
      where: { module: moduleName },
      orderBy: { name: "asc" },
    });
    return categories.map((c) => c.name);
  },

  async addCategory(moduleName: string, name: string, actor: ActorInfo) {
    const clean = name.trim();
    if (!clean) throw new Error("Category name cannot be empty");

    const category = await prisma.cmsCategory.upsert({
      where: {
        module_name: {
          module: moduleName,
          name: clean,
        },
      },
      update: {},
      create: {
        module: moduleName,
        name: clean,
      },
    });

    const userRole = await resolveUserRole(actor.id);
    await prisma.systemActivityLog.create({
      data: {
        userId: actor.id,
        userName: actor.name || actor.email || "Administrator",
        userRole,
        action: `Added category "${clean}" to ${moduleName}`,
        category: "Settings",
        type: "settings-updated",
        status: "Created",
      },
    });

    return category;
  },

  async deleteCategory(moduleName: string, name: string, actor: ActorInfo) {
    const deleted = await prisma.cmsCategory.deleteMany({
      where: {
        module: moduleName,
        name,
      },
    });

    const userRole = await resolveUserRole(actor.id);
    await prisma.systemActivityLog.create({
      data: {
        userId: actor.id,
        userName: actor.name || actor.email || "Administrator",
        userRole,
        action: `Deleted category "${name}" from ${moduleName}`,
        category: "Settings",
        type: "settings-updated",
        status: "Deleted",
      },
    });

    return deleted;
  },

  // 4. Aggregated Stats
  async getStats() {
    const [
      activeNotices,
      totalIncubations,
      graduatedStartups,
      upcomingEvents,
      totalMentors,
      totalStudents,
      pendingQueries,
      totalUsers,
      totalApplications,
    ] = await Promise.all([
      prisma.cmsNotice.count({ where: { active: true } }),
      prisma.cmsIncubation.count(),
      prisma.cmsIncubation.count({ where: { status: "Graduated" } }),
      prisma.cmsEvent.count({ where: { status: "Upcoming" } }),
      prisma.cmsTeamMember.count({ where: { category: "faculty" } }),
      prisma.cmsTeamMember.count({ where: { category: "student" } }),
      prisma.cmsQuery.count({ where: { status: "New" } }),
      prisma.user.count(),
      prisma.application.count(),
    ]);

    return {
      activeNotices,
      totalIncubations,
      graduatedStartups,
      upcomingEvents,
      totalMentors,
      totalStudents,
      pendingQueries,
      totalUsers,
      totalApplications,
    };
  },
};
