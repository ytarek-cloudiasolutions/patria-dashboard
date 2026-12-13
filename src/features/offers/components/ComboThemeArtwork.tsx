import christmasBunting from "../assets/christmas-bunting.png";
import christmasSnow from "../assets/christmas-snow.png";
import ramadanBunting from "../assets/ramadan-bunting.png";
import ramadanMoonLantern from "../assets/ramadan-moon-lantern.png";
import ramadanMosque from "../assets/ramadan-mosque.png";
import ramadanStars from "../assets/ramadan-stars.png";

interface ComboThemeArtworkProps {
  type: string;
}

interface ComboTypeBadgeProps {
  type: string;
  className?: string;
}

const ComboThemeArtwork = ({ type }: ComboThemeArtworkProps) => {
  const theme = type.toLowerCase();

  if (theme === "christmas") {
    return (
      <div
        aria-hidden="true"
        className="absolute inset-0 overflow-hidden bg-gradient-to-b from-[#A71E1A] to-[#862F2F]"
      >
        <img
          src={christmasSnow}
          alt=""
          className="absolute left-0 top-0 h-4/5 w-[61.2%]"
        />
        <img
          src={christmasBunting}
          alt=""
          className="absolute left-0 top-0 z-20 h-[15%] w-full"
        />
      </div>
    );
  }

  if (theme === "ramadan") {
    return (
      <div
        aria-hidden="true"
        className="absolute inset-0 overflow-hidden bg-[#F3E8D2]"
      >
        <img
          src={ramadanMosque}
          alt=""
          className="absolute bottom-0 left-0 h-[34.4%] w-full"
        />
        <img
          src={ramadanStars}
          alt=""
          className="absolute left-[5.9%] top-[22.7%] h-[68.3%] w-[90.1%]"
        />
        <img
          src={ramadanBunting}
          alt=""
          className="absolute left-0 top-0 z-20 h-[13.1%] w-full"
        />
        <img
          src={ramadanMoonLantern}
          alt=""
          className="absolute right-0 top-[14.2%] z-20 h-[32.3%] w-[15.8%]"
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 overflow-hidden bg-gradient-to-b from-[#F5F0EA] to-[#725400]"
    />
  );
};

const ComboTypeBadge = ({ type, className = "" }: ComboTypeBadgeProps) => {
  const theme = type.toLowerCase();
  const themeClassName =
    theme === "christmas"
      ? "border-[#C90000] bg-[#C90000] text-white"
      : theme === "ramadan"
        ? "border-[#7E00D7] bg-[#F3E9FA] text-[#9524E4]"
        : "border-[#595959] bg-[#DCDCDC] text-[#23252A]";

  return (
    <span
      className={`inline-flex h-6 items-center justify-center whitespace-nowrap rounded-[30px] border px-3 py-0 text-[13px] font-semibold leading-4 tracking-[0.26px] ${themeClassName} ${className}`}
    >
      {type}
    </span>
  );
};

export { ComboThemeArtwork, ComboTypeBadge };
