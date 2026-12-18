import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const ScrollToTop = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    // 1. Scroll window (for public site)
    window.scrollTo(0, 0);

    // 2. Scroll mechanic content (for portal which uses inner scrolling)
    const mechanicContent = document.querySelector('.mechanic-content');
    if (mechanicContent) {
      mechanicContent.scrollTo(0, 0);
    }
  }, [pathname]);

  return null;
};

export default ScrollToTop;
