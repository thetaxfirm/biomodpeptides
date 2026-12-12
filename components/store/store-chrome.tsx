"use client";
import { usePathname } from 'next/navigation';
import { Header } from './header';
import { Footer } from './content';
import { EmailOffer } from './email-offer';
import styles from './store-chrome.module.css';

export function StoreChrome({ children }: { children: React.ReactNode }) {
    const path = usePathname();
    if (path !== '/admin' && !path?.startsWith('/admin/')) return <><Header/>{children}<Footer/><EmailOffer/></>;
    return <>
        <header className={styles.header}>
            <a href="/admin" aria-label="TryBiomod administration home"><img src="/brand/logo-navy-registered-v41.svg" alt="BIOMOD" width="200" height="65"/></a>
            <span>TryBiomod Administration</span>
            <a href="/">View storefront</a>
        </header>
        {children}
        <footer className={styles.footer}>trybiomod.com · Administrator access only</footer>
    </>;
}
