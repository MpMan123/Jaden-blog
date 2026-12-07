"use client";

import Home from '@/pages/Home';
import Layout from '@/components/Layout'
import Archive from '@/pages/Archive'
import Project from '@/pages/Project'
import WriteUp from '@/pages/WriteUp'
import About from '@/pages/About'
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import ScrollToHash from '@/components/ScrollToHash'
import { CmsArticle } from '@/features/cms/PublicPosts';

const cmsEnabled = process.env.NEXT_PUBLIC_CMS_ENABLED === '1';

// Automatically import all .jsx files from @/pages/CTF
// and create route components
const ctfContext = require.context('@/pages/WriteUp', false, /\.jsx$/);
const ctfRoutes = ctfContext.keys().map(key => {
    const Component = ctfContext(key).default;
    const name = key.match(/\.\/(.+)\.jsx$/)[1];
    return {
        path: `/writeup/${name}`,
        element: <Component />,
        key: name
    };
});



function LegacyHomeRedirect() {
    const { search, hash } = useLocation();
    return <Navigate to={{ pathname: '/', search, hash }} replace />;
}

const App = () => {
    const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "/jaden-blog";
    return (
        <Router basename={basePath}>
            <ScrollToHash />
            <Routes>
                <Route element={<Layout />}>
                    <Route index element={<Home />} />
                    <Route path="/home" element={<LegacyHomeRedirect />} />
                    <Route path="/archive" element={<Archive />} />
                    <Route path="/project" element={<Project />} />
                    <Route path="/writeup" element={<WriteUp />} />
                    <Route path="/about" element={<About />} />
                    {cmsEnabled && <Route path="/posts/:slug" element={<CmsArticle />} />}
                    {ctfRoutes.map(route => (
                        <Route key={route.key} path={route.path} element={route.element} />
                    ))}
                </Route>
            </Routes>
        </Router>
    );
}

export default App;
