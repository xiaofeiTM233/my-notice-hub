// components/common/BrandMark.tsx
export function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden>
      <svg
        viewBox="0 0 48 48"
        fill="none"
        stroke="currentColor"
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M15 10h18a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6H21l-6 5v-5a6 6 0 0 1-6-6V16a6 6 0 0 1 6-6z" />
        <path d="M15 19h18M15 25.5h12" />
      </svg>
    </span>
  )
}
