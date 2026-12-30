import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { FIGMA_EASE } from '../utils/motionPresets';

const PageTransition = ({ children }) => {
    const shouldReduceMotion = useReducedMotion();

    if (shouldReduceMotion) {
        return <div className="w-full h-full">{children}</div>;
    }

    return (
        <motion.div
            className="w-full h-full"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.26, ease: FIGMA_EASE }}
        >
            {children}
        </motion.div>
    );
};

export default PageTransition;
