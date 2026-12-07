import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const ScrollToHash = () => {
    const { hash, pathname } = useLocation();

    useEffect(() => {
        if (hash) {
            // Find the element with the ID matching the hash (minus the #)
            const id = hash.replace('#', '');
            const element = document.getElementById(id) ??
                document.getElementById(id.replaceAll('_', '-'));

            if (element) {
                const timer = setTimeout(() => {
                    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                    element.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
                }, 100);
                return () => clearTimeout(timer);
            }
        }
    }, [hash, pathname]);

    return null; // This component doesn't render anything
};

export default ScrollToHash;
