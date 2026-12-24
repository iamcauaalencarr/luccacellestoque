import { useId } from 'react';

interface BrandLogoProps {
  className?: string;
  size?: number;
  title?: string;
}

/**
 * Metallic gold & silver Lucca Cell emblem.
 * Uses unique per-instance gradient IDs so multiple logos can render safely on the same page.
 */
export function BrandLogo({
  className = '',
  size = 32,
  title = 'Lucca Cell',
}: BrandLogoProps) {
  const uid = useId().replace(/:/g, '');
  const goldId = `lc-gold-${uid}`;
  const silverId = `lc-silver-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1000 1160"
      width={size}
      height={Math.round(size * 1.16)}
      fill="none"
      className={className}
      role="img"
      aria-label={title}
    >
      <defs>
        <linearGradient id={goldId} x1="200" y1="900" x2="880" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E59A00" />
          <stop offset="28%" stopColor="#F7BA2A" />
          <stop offset="52%" stopColor="#FFE680" />
          <stop offset="76%" stopColor="#E69600" />
          <stop offset="100%" stopColor="#C86D00" />
        </linearGradient>
        <linearGradient id={silverId} x1="40" y1="1080" x2="780" y2="520" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A6A8AD" />
          <stop offset="35%" stopColor="#D7D9DD" />
          <stop offset="68%" stopColor="#F2F3F5" />
          <stop offset="100%" stopColor="#C2C4C9" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${goldId})`}
        d="M214 402 C256 362 316 340 384 334 C394 218 486 108 712 40 C754 146 710 276 588 352 C666 340 760 342 830 378 C886 406 928 450 952 486 C958 495 955 506 946 512 C886 550 830 572 800 598 C772 622 768 654 786 692 C806 734 868 784 948 824 C956 828 959 838 954 846 L864 1004 C859 1012 848 1014 840 1008 L786 966 C779 960 777 950 781 942 L836 854 C762 812 708 764 686 706 C666 654 676 594 720 546 C748 516 786 492 832 474 C764 438 666 432 560 448 C508 456 462 466 420 462 L512 554 C554 540 606 544 644 574 C664 590 676 610 680 630 C681 638 674 644 666 642 L606 626 C590 622 574 634 574 652 C574 668 584 680 600 684 L658 692 C666 693 671 702 666 710 C650 738 622 758 588 764 C544 772 496 754 468 716 C450 692 442 662 444 632 L214 402 Z"
      />
      <path
        fill={`url(#${silverId})`}
        d="M174 424 L224 474 C156 548 122 642 126 742 C132 886 218 1012 346 1054 C396 1070 448 1068 502 1052 C542 1040 584 1038 626 1046 L544 964 C534 954 532 938 540 924 L362 746 C332 762 296 752 278 724 L262 698 C258 692 260 684 266 680 L292 664 C298 660 306 662 312 666 L342 694 C362 712 380 712 396 704 L574 882 C588 874 606 876 618 888 L800 1070 C818 1088 814 1118 790 1128 C726 1156 648 1146 584 1122 C546 1108 506 1106 466 1118 C406 1136 346 1148 288 1132 C164 1098 76 986 46 846 C18 712 48 566 146 454 L174 424 Z"
      />
    </svg>
  );
}
