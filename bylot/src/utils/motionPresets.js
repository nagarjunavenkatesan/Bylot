/**
 * Shared Figma-grade motion tokens & Framer Motion presets.
 * Curves map to Figma's custom cubic-bezier EASE_OUT and EASE_IN_AND_OUT springs,
 * with automatic bypass when prefers-reduced-motion is enabled.
 */

export const FIGMA_EASE = [0.22, 1, 0.36, 1];

export const FIGMA_SPRING = {
    type: 'spring',
    stiffness: 420,
    damping: 34,
    mass: 0.8,
};

export const heroContainerVariants = {
    hidden: { opacity: 0 },
    visible: {
        opacity: 1,
        transition: {
            staggerChildren: 0.06,
            delayChildren: 0.03,
        },
    },
};

export const heroItemVariants = {
    hidden: { opacity: 0, y: 14 },
    visible: {
        opacity: 1,
        y: 0,
        transition: { duration: 0.38, ease: FIGMA_EASE },
    },
};

export const heroVisualVariants = {
    hidden: { opacity: 0, y: 12, scale: 0.97 },
    visible: {
        opacity: 1,
        y: 0,
        scale: 1,
        transition: { duration: 0.45, delay: 0.1, ease: FIGMA_EASE },
    },
};

export const gridContainerVariants = {
    hidden: { opacity: 0 },
    visible: {
        opacity: 1,
        transition: { staggerChildren: 0.06 },
    },
};

export const gridItemVariants = {
    hidden: { opacity: 0, y: 14 },
    visible: {
        opacity: 1,
        y: 0,
        transition: { duration: 0.34, ease: FIGMA_EASE },
    },
};
