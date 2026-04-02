"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useTenantAuth } from "@/hooks/useTenantAuth";
import { Lock, User, Briefcase } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getSupabase, setRememberMe } from "@/lib/supabase/client";
import { saveEmployeeSession, getEmployeeSession, redirectByRole } from "@/lib/employeeSession";

export default function TenantLoginPage() {
    const [email, setEmail]         = useState("");
    const [password, setPassword]   = useState("");
    const [rememberMe, setRememberMeState] = useState(false); // OFF by default
    const [ready, setReady]         = useState(false); // true once auth check done

    const { login, loading: designerLoading, error: designerError, isAuthenticated } = useTenantAuth();
    const [employeeLoading, setEmployeeLoading] = useState(false);
    const [employeeError, setEmployeeError]     = useState("");

    const router = useRouter();

    // ── Auth check on mount ──────────────────────────────────────────────────
    // Run ONCE before showing the form.
    // If a valid session exists → redirect silently (no flicker).
    // Otherwise show the form.
    useEffect(() => {
        // 1. Employee session in storage (localStorage if remembered, sessionStorage otherwise)
        const emp = getEmployeeSession();
        if (emp) {
            try { redirectByRole(emp.roles ?? [], router.push); }
            catch { router.push("/employee-dashboard"); }
            return; // stay in loading state, redirect will fire
        }

        // 2. Admin Supabase session — check asynchronously
        getSupabase().auth.getSession().then(({ data: { session } }) => {
            if (session) {
                router.push("/dashboard");
                return;
            }
            setReady(true); // no existing session → show the form
        });
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    // ── Handlers ─────────────────────────────────────────────────────────────

    const handleDesignerLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        const success = await login(email, password);
        if (success) router.push("/dashboard");
    };

    const handleEmployeeLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setEmployeeLoading(true);
        setEmployeeError("");

        // Set remember-me flag BEFORE signInWithPassword so the storage adapter
        // knows where to save the token.
        setRememberMe(rememberMe);

        const supabase = getSupabase();
        try {
            const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
            if (signInError || !data.session) {
                setEmployeeError("Invalid email or password.");
                setEmployeeLoading(false);
                return;
            }

            const res = await fetch("/api/auth/employee-login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ access_token: data.session.access_token }),
            });

            if (!res.ok) {
                const d = await res.json().catch(() => ({}));
                setEmployeeError(d.error || "Login failed. Please try again.");
                await supabase.auth.signOut();
                setEmployeeLoading(false);
                return;
            }

            const body = await res.json().catch(() => ({}));
            const employee = body.employee;

            if (!employee) {
                setEmployeeError("Login failed. Please try again.");
                await supabase.auth.signOut();
                setEmployeeLoading(false);
                return;
            }

            // Save employee profile — localStorage if "Remember Me", else sessionStorage
            saveEmployeeSession(employee, rememberMe);
            redirectByRole(employee.roles ?? [], router.push);

        } catch (error: unknown) {
            console.error("Employee login error:", error);
            await supabase.auth.signOut().catch(() => {});
            setEmployeeError("Login failed. Please try again.");
        } finally {
            setEmployeeLoading(false);
        }
    };

    // ── Render ───────────────────────────────────────────────────────────────

    // Show a blank loading state until auth check finishes — prevents form flash
    if (!ready) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-gray-50">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#0F172A] border-t-transparent" />
            </div>
        );
    }

    return (
        <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
            <Card className="w-full max-w-md">
                <CardHeader className="text-center pb-2">
                    <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#0F172A]/10">
                        <Lock className="h-6 w-6 text-[#0F172A]" />
                    </div>
                    <CardTitle className="text-2xl">Client & Team Portal</CardTitle>
                    <CardDescription>Secure access for designers and employees</CardDescription>
                </CardHeader>
                <CardContent>
                    <Tabs defaultValue="employee" className="w-full">
                        <TabsList className="grid w-full grid-cols-2 mb-6">
                            <TabsTrigger value="designer">Designer / Admin</TabsTrigger>
                            <TabsTrigger value="employee">Employee</TabsTrigger>
                        </TabsList>

                        <TabsContent value="designer">
                            <form onSubmit={handleDesignerLogin} className="space-y-4">
                                <div className="space-y-2">
                                    <Label htmlFor="d-email">Email</Label>
                                    <div className="relative">
                                        <Briefcase className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                                        <Input id="d-email" className="pl-9" type="email"
                                            placeholder="admin@example.com" value={email}
                                            onChange={e => setEmail(e.target.value)} required disabled={designerLoading}
                                            suppressHydrationWarning />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <Label htmlFor="d-password">Password</Label>
                                        <Link href="/forgot-password" className="text-sm text-[#0F172A] hover:underline">
                                            Forgot password?
                                        </Link>
                                    </div>
                                    <Input id="d-password" type="password" value={password}
                                        onChange={e => setPassword(e.target.value)} required disabled={designerLoading} />
                                </div>
                                {designerError && (
                                    <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{designerError}</div>
                                )}
                                <Button type="submit" className="w-full bg-[#0F172A]" disabled={designerLoading}>
                                    {designerLoading ? "Signing in..." : "Sign In"}
                                </Button>
                            </form>
                        </TabsContent>

                        <TabsContent value="employee">
                            <form onSubmit={handleEmployeeLogin} className="space-y-4">
                                <div className="space-y-2">
                                    <Label htmlFor="e-email">Employee Email</Label>
                                    <div className="relative">
                                        <User className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                                        <Input id="e-email" className="pl-9" type="email"
                                            placeholder="employee@example.com" value={email}
                                            onChange={e => setEmail(e.target.value)} required disabled={employeeLoading}
                                            suppressHydrationWarning />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="e-password">Password</Label>
                                    <Input id="e-password" type="password" value={password}
                                        onChange={e => setPassword(e.target.value)} required disabled={employeeLoading} />
                                </div>

                                {/* Remember Me — OFF by default (tab-isolated session) */}
                                <div className="flex items-center gap-2">
                                    <input
                                        id="remember-me"
                                        type="checkbox"
                                        checked={rememberMe}
                                        onChange={e => setRememberMeState(e.target.checked)}
                                        className="h-4 w-4 rounded border-gray-300 text-emerald-600 accent-emerald-600 cursor-pointer"
                                    />
                                    <label htmlFor="remember-me" className="text-sm text-gray-600 cursor-pointer select-none">
                                        Remember me on this device
                                    </label>
                                </div>

                                {employeeError && (
                                    <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{employeeError}</div>
                                )}
                                <Button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700" disabled={employeeLoading}>
                                    {employeeLoading ? "Verifying..." : "Employee Sign In"}
                                </Button>
                            </form>
                        </TabsContent>
                    </Tabs>

                    <div className="mt-6 pt-4 border-t border-gray-100 text-center text-sm">
                        <p className="text-muted-foreground">
                            Don&apos;t have an account?{" "}
                            <Link href="/signup" className="text-[#0F172A] hover:underline font-medium">
                                Create Designer Account
                            </Link>
                        </p>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
