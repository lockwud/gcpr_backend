import { z } from "zod";

/**
 * BASE SIGN UP (DO NOT TOUCH)
 * 
 * Note: The 'role' field is mapped to 'userType' in the service layer.
 * For RBAC-enabled systems, use 'userType' for base user category and
 * assign roles via /admin/rbac/users/:userId/roles endpoint after registration.
 */
export const signUpSchema = z.object({
  fullName: z.string().min(1, "Full name is required"),
  email: z.string().email("Valid email is required").optional().nullable(),
  password: z.string().min(6, "Password must be at least 6 characters"),
  dateOfBirth: z.string().optional(),
  address: z.string().optional(),
  digitalAddress: z.string().optional(),
  phoneNumber: z.string().min(1, "Phone number is required"),
  gender: z.enum(["MALE", "FEMALE"]),
  // userType determines core workflow access (mobile vs web admin portal)
  // SERVICE_PROVIDER: Clinical workflows + optional admin capabilities via RBAC
  // CAREGIVER: Mobile-first caregiver workflows only (cannot receive RBAC roles)
  // ADMIN: Web-first system management + optional clinical workflows via RBAC
  role: z.enum(["SERVICE_PROVIDER", "CAREGIVER", "ADMIN"]).transform((val) => {
    // Normalize to userType naming convention
    return val;
  }),
  profileImage: z.string().optional(),
  otpChannel: z.enum(["sms", "email"]),
  verified: z.boolean().optional().default(false),
  profileCompleted: z.boolean().optional().default(false),
});
