"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { HomeIcon } from "@/app/_components/home-icon";

const navigation = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How It Works" },
  { href: "#wedding-websites", label: "Wedding Websites" },
];

export function HomeHeader() {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  return (
    <header
      className="border-line bg-ivory/95 sticky top-0 z-50 border-b backdrop-blur-md"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <div className="page-width flex h-20 items-center justify-between gap-3">
        <Link
          href="/"
          aria-label="Make My Marriage home"
          className="font-display text-forest text-[23px] leading-none tracking-[-0.06em] sm:text-[29px]"
        >
          Make My Marriage<span className="text-clay">.</span>
        </Link>
        <nav
          aria-label="Main navigation"
          className="hidden items-center gap-7 lg:flex"
        >
          {navigation.map(({ href, label }) => (
            <a key={href} href={href} className="nav-link">
              {label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-3 sm:gap-6">
          <Link
            href="/login"
            prefetch={false}
            className="nav-link hidden sm:inline-flex"
          >
            Sign In
          </Link>
          <Link
            href="/register"
            prefetch={false}
            className="button-primary !min-h-10 !px-3 !text-[11px] sm:!px-5 sm:!text-sm"
          >
            Start Planning
          </Link>
          <button
            ref={toggle}
            type="button"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-navigation"
            onClick={() => setOpen(!open)}
            className="hover:bg-linen flex h-11 w-11 shrink-0 items-center justify-center rounded-lg lg:hidden"
          >
            <HomeIcon name={open ? "close" : "menu"} />
          </button>
        </div>
      </div>
      <nav
        id="mobile-navigation"
        aria-label="Mobile navigation"
        hidden={!open}
        className="border-line bg-ivory border-t px-6 py-4 lg:hidden"
      >
        {[...navigation, { href: "/login", label: "Sign In" }].map(
          ({ href, label }) => (
            <a
              key={href}
              href={href}
              onClick={() => setOpen(false)}
              className="hover:bg-linen block rounded-lg px-3 py-3 text-sm"
            >
              {label}
            </a>
          ),
        )}
      </nav>
    </header>
  );
}
