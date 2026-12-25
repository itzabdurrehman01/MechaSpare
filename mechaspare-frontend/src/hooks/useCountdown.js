import { useEffect, useState } from 'react';

/** Seconds left, counting down to 0: const [left, start] = useCountdown(); start(60). */
const useCountdown = () => {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!left) return undefined;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);
  return [left, setLeft];
};

export default useCountdown;
