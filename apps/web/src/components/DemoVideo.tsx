import { useAuth } from "../auth";

type Props = {
  src: string | null;
  poster: string;
  title: string;
};

/**
 * Homepage / detail demo clip.
 * Respects the user's reduced-motion preference: show a still instead of autoplay.
 */
export function DemoVideo({ src, poster, title }: Props) {
  const { user } = useAuth();
  const reducedMotion =
    user?.prefs.reducedMotion ||
    (typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

  if (!src || reducedMotion) {
    return <img className="demo-media" src={poster} alt={`${title} thumbnail`} />;
  }

  return (
    <video
      className="demo-media"
      src={src}
      poster={poster}
      muted
      playsInline
      loop
      autoPlay
      controls
      aria-label={`${title} demo`}
    />
  );
}
