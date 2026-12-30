interface BrandLogoProps {
  className?: string;
}

/**
 * Minimalist monochrome slate logo (#334155 + white):
 * Four viewfinder corner brackets framing a crisp optical lens and focus dot.
 */
export function BrandLogo({ className = 'h-9 w-9' }: BrandLogoProps) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Logo Camera thông minh quản lý lớp học"
    >
      <rect width="36" height="36" rx="9" fill="#334155" />
      <path
        d="M9 14V11.2C9 9.985 9.985 9 11.2 9H14M22 9H24.8C26.015 9 27 9.985 27 11.2V14M27 22V24.8C27 26.015 26.015 27 24.8 27H22M14 27H11.2C9.985 27 9 26.015 9 24.8V22"
        stroke="#FFFFFF"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="18" r="5" stroke="#FFFFFF" strokeWidth="2.1" />
      <circle cx="18" cy="18" r="1.8" fill="#FFFFFF" />
    </svg>
  );
}
