/** The Truth Market mark: a white check on a blue rounded square. Same artwork as /logo-mark.svg. */
export function LogoMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <img src="/icons/icon-192.png?v=2" alt="" aria-hidden="true" draggable={false} className={`${className} rounded-lg object-cover`} />
  );
}

export default function Logo({ markClassName }: { markClassName?: string }) {
  return (
    <span className="tm-logo flex items-center gap-2 text-[1.65rem] leading-none">
      {markClassName && <LogoMark className={markClassName} />}
      Truth Market
    </span>
  );
}
