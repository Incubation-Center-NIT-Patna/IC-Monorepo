import { z } from "zod";

export const teamMemberInputSchema = z.object({
  userId: z.string().min(1),
  position: z.string().min(1).max(80).trim().default("Member"),
  order: z.coerce.number().int().default(0),
});

export const createTeamSchema = z.object({
  name: z.string().min(2, "Team name must be at least 2 characters").max(100).trim(),
  description: z.string().max(500).optional(),
  type: z.enum(["OPERATIONAL", "GLOBAL", "FACULTY"]).default("OPERATIONAL"),
  order: z.coerce.number().int().default(0),
  roleIds: z.array(z.string()).optional(),
  permissionKeys: z.array(z.string()).optional(),
  memberUserIds: z.array(z.string()).optional(),
  members: z.array(teamMemberInputSchema).optional(),
});

export const updateTeamSchema = z.object({
  name: z.string().min(2).max(100).trim().optional(),
  description: z.string().max(500).optional().nullable(),
  type: z.enum(["OPERATIONAL", "GLOBAL", "FACULTY"]).optional(),
  order: z.coerce.number().int().optional(),
  roleIds: z.array(z.string()).optional(),
  permissionKeys: z.array(z.string()).optional(),
  memberUserIds: z.array(z.string()).optional(),
  members: z.array(teamMemberInputSchema).optional(),
  leadUserId: z.string().min(1).nullable().optional(),
  coLeadUserIds: z.array(z.string().min(1)).optional(),
});

export const updateTeamRolesSchema = z.object({
  roleIds: z.array(z.string()),
});

export const addMembersSchema = z.object({
  userIds: z.array(z.string()).min(1, "At least one user ID is required"),
  position: z.string().min(1).max(80).trim().default("Member"),
});

export const createAndAddMemberSchema = z.object({
  name: z.string().min(1, "Name is required").max(120).trim(),
  email: z.string().email("Valid email is required").trim().toLowerCase(),
  phoneNumber: z.string().max(30).optional().nullable(),
  department: z.string().max(150).trim().optional().nullable(),
  post: z.string().max(150).trim().optional().nullable(),
  bio: z.string().max(2000).trim().optional().nullable(),
  linkedin: z.string().max(300).trim().optional().nullable(),
  github: z.string().max(300).trim().optional().nullable(),
  instagram: z.string().max(300).trim().optional().nullable(),
  position: z.string().min(1).max(80).trim().default("Member"),
  roleIds: z.array(z.string()).optional().default([]),
});

export const updateMemberRolesSchema = z.object({
  roleIds: z.array(z.string()),
});

export const updateMemberPositionSchema = z.object({
  position: z.string().min(1, "Position is required").max(80).trim(),
  order: z.coerce.number().int().optional(),
});

export type CreateTeamInput = z.infer<typeof createTeamSchema>;
export type UpdateTeamInput = z.infer<typeof updateTeamSchema>;
export type AddMembersInput = z.infer<typeof addMembersSchema>;
export type CreateAndAddMemberInput = z.infer<typeof createAndAddMemberSchema>;
export type UpdateMemberPositionInput = z.infer<typeof updateMemberPositionSchema>;
