"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { X, ArrowUpRight } from "lucide-react";
import type { Locale } from "@/i18n/routing";
import { navigationItems } from "@/content/navigation";
import SettingLang from "./SettingLang";
import { chapterLink } from "./chapterLink";
import BrandMark from "./BrandMark";

// Use a document fragment on the home page so a hashchange also updates
// both locale links. Other pages retain normal Next.js routing.
function NavigationLink({
  href, current, children, close,
}: {
  href: string;
  current: boolean;
  children: ReactNode;
  close?: () => void;
}) {
  if (href.startsWith("#")) {
    return (
      <a href={href} onClick={(event) => {
        close?.();
        chapterLink(event);
      }}>{children}</a>
    );
  }
  return (
    <Link href={href} onClick={close} aria-current={current ? "page" : undefined}>
      {children}
    </Link>
  );
}

export default function Header({ locale }: { locale: Locale }) {
  const pathname = usePathname();
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const menuOpen = menuPath === pathname;
  const toggle = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  const c =
    locale === "ja"
      ? { home: "ホーム", menu: "メニュー", closeMenu: "メニューを閉じる" }
      : { home: "Home", menu: "Menu", closeMenu: "Close menu" };

  function closeMenu() {
    setMenuPath(null);
  }
  function destination(path: string) {
    if (path === "contact" && pathname === `/${locale}`) return "#contact";
    return `/${locale}/${path}`;
  }
  function isCurrent(path: string) {
    return pathname === `/${locale}/${path}` || pathname.startsWith(`/${locale}/${path}/`);
  }

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 961px)");
    const closeOnDesktop = () => {
      if (desktop.matches) setMenuPath(null);
    };
    const closeOnHistory = () => setMenuPath(null);
    desktop.addEventListener("change", closeOnDesktop);
    window.addEventListener("popstate", closeOnHistory);
    window.addEventListener("pageshow", closeOnHistory);
    return () => {
      desktop.removeEventListener("change", closeOnDesktop);
      window.removeEventListener("popstate", closeOnHistory);
      window.removeEventListener("pageshow", closeOnHistory);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const content = Array.from(document.querySelectorAll<HTMLElement>("main, .site-footer"));
    const previousInert = content.map((element) => element.inert);
    const previousOverflow = document.body.style.overflow;
    content.forEach((element) => {
      element.inert = true;
    });
    document.body.style.overflow = "hidden";
    return () => {
      content.forEach((element, index) => {
        element.inert = previousInert[index];
      });
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);

  return (
    <header
      ref={header}
      className={`site-header${pathname === "/" + locale ? " is-home" : ""}${menuOpen ? " menu-visible" : ""}`}
      onKeyDown={(event) => {
        if (!menuOpen) return;
        if (event.key === "Escape") {
          closeMenu();
          toggle.current?.focus();
        }
        if (event.key === "Tab") {
          const controls = Array.from(
            header.current?.querySelectorAll<HTMLElement>("a, button") ?? [],
          ).filter((element) => element.getClientRects().length > 0);
          const first = controls[0],
            last = controls[controls.length - 1];
          if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last?.focus();
          }
          if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first?.focus();
          }
        }
      }}
    >
      <div className="header-inner page-width">
        <Link
          href={`/${locale}`}
          className="wordmark"
          onClick={closeMenu}
          aria-label={`Abocado · ${c.home}`}
        >
          <BrandMark />
        </Link>
        <nav
          aria-label={locale === "ja" ? "メインナビゲーション" : "Main navigation"}
          className="desktop-nav"
        >
          {navigationItems.map(({ path, label }) => (
            <NavigationLink href={destination(path)} key={path} current={isCurrent(path)}>
              {label[locale]}
            </NavigationLink>
          ))}
        </nav>
        <div className="header-controls">
          <SettingLang locale={locale} onNavigate={closeMenu} />
          <noscript>
            <a className="menu-fallback" href="#footer-nav">
              {c.menu}
            </a>
          </noscript>
          <button
            className="menu-toggle"
            ref={toggle}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? c.closeMenu : c.menu}
            onClick={() => setMenuPath(menuOpen ? null : pathname)}
          >
            {menuOpen ? (
              <X size={28} strokeWidth={1.6} aria-hidden="true" />
            ) : (
              <span aria-hidden="true" className="hamburger" />
            )}
          </button>
        </div>
      </div>
      <nav
        id="mobile-menu"
        className="mobile-nav"
        hidden={!menuOpen}
        aria-label={locale === "ja" ? "モバイルナビゲーション" : "Mobile navigation"}
      >
        <div className="mobile-destinations">
          {navigationItems.map(({ path, label }, index) => (
            <NavigationLink
              href={destination(path)}
              key={path}
              close={closeMenu}
              current={isCurrent(path)}
            >
              <span className="menu-number" aria-hidden="true">
                {index + 1}
              </span>
              <span>{label[locale]}</span>
              <ArrowUpRight size={26} aria-hidden="true" />
            </NavigationLink>
          ))}
        </div>
      </nav>
    </header>
  );
}
