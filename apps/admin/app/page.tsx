"use client";

import { signIn } from "next-auth/react";
import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { ClipLoader } from "react-spinners";

import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from "@/components/ui/form";

import { Button } from "@/components/ui/button";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { Input } from "@/components/ui/input";

import { loginSchema, LoginFormValues } from "@/lib/validations/login.schema";
import { toast } from "sonner";
import { redirect } from "next/navigation";

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setIsLoading(true);

    const result = await signIn("credentials", {
      redirect: false,
      ...values,
      callbackUrl: "/dashboard",
    });

    setIsLoading(false);
    if (result?.ok) {
      toast.success("Login succesfull");
      redirect("/dashboard");
    }
    if (result?.error) {
      toast.error("Invalid email or password");
      return;
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-linear-to-br from-primary/20 via-accent/10 to-secondary/40 animate-fade-in">
      <div
        className="w-full max-w-md px-8 py-10 rounded-(--radius)
        bg-card/60 backdrop-blur-xl shadow-xl border border-border
        animate-slide-up"
      >
        <h1 className="text-4xl font-semibold text-primary text-center">
          TheNailCabin
        </h1>
        <p className="text-muted-foreground text-sm text-center mb-8">
          Admin Panel Access
        </p>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {/* Email */}
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground z-10" />
                      <Input
                        {...field}
                        className="pl-10 h-12 bg-background/70 backdrop-blur-md"
                        placeholder="admin@thenailcabin.com"
                        disabled={isLoading}
                      />
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Password */}
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Password</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground z-10" />
                      <Input
                        {...field}
                        type={showPassword ? "text" : "password"}
                        className="pl-10 pr-10 h-12 bg-background/70 backdrop-blur-md"
                        placeholder="Enter your password"
                        disabled={isLoading}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition"
                      >
                        {showPassword ? <EyeOff /> : <Eye />}
                      </button>
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* {form.formState.errors.root && (
              <p className="text-destructive text-sm text-center animate-shake">
                {form.formState.errors.root.message}
              </p>
            )} */}

            <Button
              type="submit"
              className="w-full h-12 bg-primary text-primary-foreground hover:scale-[1.02] active:scale-[0.98]"
              disabled={isLoading}
            >
              {isLoading ? <ClipLoader size={20} /> : "Sign In"}
            </Button>
          </form>
        </Form>

        <p className="mt-8 text-xs text-center text-muted-foreground">
          © 2024 TheNailCabin. All rights reserved.
        </p>
      </div>
    </div>
  );
}
