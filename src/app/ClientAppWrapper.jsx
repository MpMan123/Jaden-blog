"use client";

import dynamic from 'next/dynamic';
import { useEffect } from 'react';

const App = dynamic(() => import('@/app/App'), {
    ssr: false,
    loading: () => <p className="p-6" role="status">Opening Jaden Blog…</p>,
});

export default function ClientAppWrapper() {
    useEffect(() => {
        const icons = document.createElement('link');
        icons.rel = 'stylesheet';
        icons.href = 'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap';
        document.head.append(icons);
        return () => icons.remove();
    }, []);
    return <App />;
}
