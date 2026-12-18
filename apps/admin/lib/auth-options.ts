import type { NextAuthOptions } from "next-auth";
import Credentials from "next-auth/providers/credentials";

export const authOptions: NextAuthOptions = {
  providers: [
    Credentials({
      name: "credentials",

      credentials: {
        email: { label: "Email", type: "text" },
        password: { label: "Password", type: "password" },
      },

      async authorize(credentials) {
        if (!credentials) return null;

        try {
          const res = await fetch(
            `${process.env.NEXT_PUBLIC_API_URL}/api/v1/admin/login`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(credentials),
            },
          );

          const result = await res.json();

          // 🔐 unwrap backend response safely
          const payload = result.data ?? result;

          if (!res.ok || !payload?.token || !payload?.admin) {
            console.error("LOGIN FAILED:", result);
            return null;
          }

          return {
            // The API sends `id`; `_id` is kept for responses from older deploys.
            id: payload.admin.id ?? payload.admin._id,
            name: payload.admin.name,
            email: payload.admin.email,
            accessToken: payload.token,
          };
        } catch (error) {
          console.error("AUTH ERROR:", error);
          return null;
        }
      },
    }),
  ],

  session: { strategy: "jwt" },

  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.accessToken = user.accessToken;
      }
      return token;
    },

    async session({ session, token }) {
      session.user.id = token.id as string;
      session.accessToken = token.accessToken as string;
      return session;
    },
  },

  pages: { signIn: "/" },

  secret: process.env.NEXTAUTH_SECRET,
};
