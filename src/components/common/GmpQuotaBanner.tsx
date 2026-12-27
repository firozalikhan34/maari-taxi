import React, { useEffect, useState } from 'react';

export const GmpQuotaBanner: React.FC = () => {
  const [exceeded, setExceeded] = useState(false);

  useEffect(() => {
    const handler = () => setExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  if (!exceeded) return null;

  return (
    <div
      role="alert"
      className="sticky top-0 z-50 w-full bg-amber-50 border-b border-amber-300 text-amber-950 px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 shadow-sm"
    >
      <div>
        <strong className="font-bold">Google Maps quota exceeded:</strong>{' '}
        Address suggestions or route calculation may be unavailable. Please try again later or contact support.
      </div>
      <button
        type="button"
        onClick={() => setExceeded(false)}
        className="px-2 py-0.5 rounded bg-amber-200/80 hover:bg-amber-300 font-bold text-[11px] cursor-pointer"
      >
        Dismiss
      </button>
    </div>
  );
};
