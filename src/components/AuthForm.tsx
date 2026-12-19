"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { login, signup, type AuthState } from "@/app/login/actions";
import { useT } from "@/components/LangProvider";
import { WeightArt } from "./WeightArt";
import { Brand } from "./Brand";
import { Dumbbell, Users } from "lucide-react";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const action = mode === "login" ? login : signup;
  const [state, formAction, pending] = useActionState<AuthState, FormData>(action, {});
  const t = useT();
  const [role, setRole] = useState<"athlete" | "coach">("athlete");

  return (
    <div className="auth-shell">
      <div className="brand-stage">
        <Brand />
        <WeightArt />
      </div>
      <div className="auth-content">
        <div className="mb-6">
          <h1 className="text-3xl font-bold">
            {mode === "login" ? t("auth.welcomeBack") : t("auth.createAccount")}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {mode === "login" ? t("auth.loginSub") : t("auth.registerSub")}
          </p>
        </div>

        <form action={formAction} className="space-y-4">
          {mode === "register" && (
            <>
              <Field
                label={t("auth.name")}
                name="display_name"
                type="text"
                placeholder={t("auth.namePh")}
                autoComplete="name"
              />
              <div>
                <span className="mb-1.5 block text-sm font-medium text-muted">
                  {t("auth.roleLabel")}
                </span>
                <input type="hidden" name="role" value={role} />
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ["athlete", Dumbbell, t("auth.roleAthlete")],
                      ["coach", Users, t("auth.roleCoach")],
                    ] as const
                  ).map(([value, Icon, label]) => (
                    <button
                      key={value}
                      aria-pressed={role === value}
                      type="button"
                      onClick={() => setRole(value)}
                      className={`rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                        role === value
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-line text-muted hover:border-muted"
                      }`}
                    >
                      <Icon size={16} className="mr-1 inline" /> {label}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-faint">{t("auth.roleHint")}</p>
              </div>
            </>
          )}
          <Field
            label={t("auth.email")}
            name="email"
            type="email"
            placeholder="jij@voorbeeld.nl"
            autoComplete="email"
            required
          />
          <Field
            label={t("auth.password")}
            name="password"
            type="password"
            placeholder="••••••••"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
          />
          {mode === "login" && (
            <div className="-mt-2 text-right">
              <Link href="/forgot" className="text-xs font-medium text-primary hover:underline">
                {t("auth.forgot")}
              </Link>
            </div>
          )}

          {state.error && (
            <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger ring-1 ring-danger/30">
              {state.error}
            </p>
          )}
          {state.message && (
            <p className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300 ring-1 ring-emerald-500/30">
              {state.message}
            </p>
          )}

          <button type="submit" disabled={pending} className="w-full btn-primary">
            {pending ? t("auth.working") : mode === "login" ? t("auth.login") : t("auth.register")}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-muted">
          {mode === "login" ? (
            <>
              {t("auth.noAccount")}{" "}
              <Link href="/register" className="font-medium text-primary hover:underline">
                {t("auth.registerLink")}
              </Link>
            </>
          ) : (
            <>
              {t("auth.haveAccount")}{" "}
              <Link href="/login" className="font-medium text-primary hover:underline">
                {t("auth.loginLink")}
              </Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}

function Field({
  label,
  ...props
}: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const [visible, setVisible] = useState(false);
  const t = useT();
  return (
    <div className="relative">
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-muted">{label}</span>
        <input
          {...props}
          type={visible ? "text" : props.type}
          style={props.type === "password" ? { paddingRight: "5rem" } : undefined}
          className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-fg placeholder:text-faint focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </label>
      {props.type === "password" && (
        <button
          className="absolute bottom-0 right-0 min-h-11 px-3 text-sm text-primary"
          type="button"
          onClick={() => setVisible((v) => !v)}
        >
          {t(visible ? "auth.hide" : "auth.show")}
        </button>
      )}
    </div>
  );
}
