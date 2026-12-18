declare global {
  namespace Express {
    interface Request {
      /** Set by requireAdmin. */
      admin?: { adminId: string; email: string };
    }
  }
}
export {};
