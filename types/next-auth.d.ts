import NextAuth from "next-auth"

declare module "next-auth" {
  interface User {
    id: string
    name: string
    email: string
    role: string
    phone?: string
    mustChangePassword?: boolean
  }

  interface Session {
    user: {
      id: string
      name: string
      email: string
      role: string
      phone?: string
      mustChangePassword?: boolean
    }
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string
    role: string
    phone?: string
    mustChangePassword?: boolean
  }
}
