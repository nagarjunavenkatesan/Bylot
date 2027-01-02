import React from 'react';
import '../styles/Card.css';

const Card = ({ children, className = '', ...props }) => {
    return (
        <div className="card-tilt-wrapper">
            <div className={`card-inner-3d ${className}`} {...props}>
                {children}
            </div>
        </div>
    );
};

export default Card;
