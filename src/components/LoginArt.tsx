/** Hình minh hoạ trang đăng nhập: cô giáo cầm máy tính bảng, đứng trước khung kính mờ. Chỉ để trang trí. */
export function LoginArt() {
  return (
    <div aria-hidden="true" className="relative grid h-full place-items-center overflow-hidden bg-linear-to-br from-red-500 to-brand-dark">
      <svg viewBox="0 0 460 520" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
        <g fill="none" stroke="#fff" strokeOpacity=".12" strokeWidth="14">
          <path d="M-20 120C90 30 170 170 280 90S430-20 500 40" />
          <path d="M-30 330c120-90 180 60 300-20s150-120 220-60" />
          <path d="M-20 500c90-110 210 10 300-60s130-60 200-20" />
        </g>
      </svg>

      <svg viewBox="0 0 320 400" className="relative w-[72%] max-w-80">
        <defs>
          <clipPath id="login-frame">
            <path d="M0-40h320v410a26 26 0 0 1-26 26H54a26 26 0 0 1-26-26z" />
          </clipPath>
        </defs>
        <rect x="28" y="40" width="264" height="356" rx="26" fill="#fff" fillOpacity=".16" stroke="#fff" strokeOpacity=".4" strokeWidth="1.5" />

        <g clipPath="url(#login-frame)">
          {/* Tóc phía sau */}
          <path d="M160 58c-46 0-66 34-66 78 0 46-10 74-18 98 28 16 140 16 168 0-8-24-18-52-18-98 0-44-20-78-66-78z" fill="#4a2318" />
          {/* Cổ và thân áo */}
          <path d="M142 178h36v44h-36z" fill="#eeb08d" />
          <path d="M160 246c-14 0-20-14-22-30-38 8-66 20-74 56-10 44-14 90-14 134h220c0-44-4-90-14-134-8-36-36-48-74-56-2 16-8 30-22 30z" fill="#fff" />
          <path d="M138 214l22 34-20 16-16-44zM182 214l-22 34 20 16 16-44z" fill="#fde2e2" />
          {/* Mặt */}
          <path d="M116 128c0-34 18-52 44-52s44 18 44 52c0 38-20 66-44 66s-44-28-44-66z" fill="#f8c6a6" />
          {/* Mái */}
          <path d="M112 134c-4-46 18-66 48-66s52 20 48 66c-8-22-20-34-34-42-14 16-38 24-54 24-4 6-6 10-8 18z" fill="#5b2c1e" />
          <g fill="none" stroke="#4a2318" strokeWidth="3" strokeLinecap="round">
            <path d="M133 135q8-7 16 0M171 135q8-7 16 0" />
          </g>
          <path d="M146 162q14 13 28 0-4 15-14 15t-14-15z" fill="#fff" stroke="#b91c1c" strokeWidth="2" strokeLinejoin="round" />
          <g fill="#ef8f7d" fillOpacity=".5">
            <circle cx="130" cy="154" r="7" />
            <circle cx="190" cy="154" r="7" />
          </g>
          {/* Máy tính bảng và tay */}
          <g transform="rotate(-5 160 318)">
            <rect x="98" y="272" width="124" height="88" rx="10" fill="#7f1d1d" />
            <rect x="106" y="280" width="108" height="72" rx="5" fill="#fef2f2" />
            <text x="160" y="326" textAnchor="middle" fontSize="28" fontWeight="700" fill="#dc2626" fontFamily="system-ui, sans-serif">
              Hello
            </text>
          </g>
          <path d="M58 300c-6 40 0 62 20 66 16 2 26-14 34-30l-12-16c-8 6-12 10-16 8-4-4-2-20 0-34z" fill="#fde2e2" />
          <path d="M262 300c6 40 0 62-20 66-16 2-26-14-34-30l12-16c8 6 12 10 16 8 4-4 2-20 0-34z" fill="#fde2e2" />
          <circle cx="107" cy="328" r="13" fill="#f8c6a6" />
          <circle cx="213" cy="322" r="13" fill="#f8c6a6" />
        </g>

        {/* Huy hiệu ngôi sao */}
        <circle cx="30" cy="318" r="28" fill="#fff" />
        <path d="m30 301 5 11 12 1.500-9 8 2.500 12L30 327.500 19.500 333.500l2.500-12-9-8 12-1.500z" fill="#facc15" />
      </svg>
    </div>
  )
}
