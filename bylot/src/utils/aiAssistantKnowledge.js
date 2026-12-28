export const QUICK_PROMPTS = [
  { id: 'sell', label: '🏪 How to Sell', query: 'How to sell a product and what is the path?' },
  { id: 'buy', label: '🛒 How to Buy', query: 'How to buy deals on Bylot?' },
  { id: 'guide', label: '📘 App Guide', query: 'Basic instructions to use the web app' },
  { id: 'security', label: '🛡️ Safe & Secure', query: 'How to stay safe and secure on Bylot?' },
  { id: 'untouched', label: '🍱 Untouched Food', query: 'What is Untouched Food?' },
  { id: 'feedback', label: '🐛 Report Issue', query: 'How to report a bug or suggest improvement?' },
];

const KNOWLEDGE_TOPICS = [
  {
    id: 'sell',
    keywords: [
      'sell', 'seller', 'list', 'listing', 'upload', 'post item', 'add product',
      'edit item', 'edit listing', 'inventory', 'stock', 'seller order', 'path to sell', 'selll'
    ],
    phrases: ['how to sell', 'sell product', 'path to sell', 'list item', 'create listing', 'seller orders'],
    reply: {
      title: 'How to Sell on Bylot',
      text: 'Follow these steps to list and manage surplus products securely:',
      steps: [
        '1. Sign in at /login (or create an account at /register and verify your email).',
        '2. Open the Sell page (/sell) from the top navigation bar.',
        '3. Save your contact phone number once when prompted (stored securely in your profile).',
        '4. Add a clear photo, select a category (Vegetables, Dairy, Bakery, Untouched Food, etc.), enter Sale Price (> ₹0), Original MRP, valid future Expiry Date, Stock Quantity, and Location / GPS.',
        '5. Edit or restock items anytime from Profile (/profile) and track buyer requests in Seller Orders (/seller/orders).',
      ],
      actions: [
        { label: 'Go to Sell (/sell)', to: '/sell' },
        { label: 'My Profile (/profile)', to: '/profile' },
        { label: 'Seller Orders (/seller/orders)', to: '/seller/orders' },
      ],
    },
  },
  {
    id: 'buy',
    keywords: [
      'buy', 'buyer', 'order', 'purchase', 'checkout', 'pickup', 'pay', 'payment',
      'cart', 'discount', 'offer', 'deal', 'save', 'near expiry', 'expiring', 'price', 'cost'
    ],
    phrases: ['how to buy', 'place order', 'buy product', 'near expiry', 'contact seller', 'best deal'],
    reply: {
      title: 'How to Buy Deals on Bylot',
      text: 'Bylot connects you directly with nearby local stores for up to 70% off:',
      steps: [
        '1. Open Home (/) or Browse (/browse) to view live local deals.',
        '2. Filter by Category pills (Daily Essentials, Expiring Soon, Untouched Food, Dairy, Bakery, etc.), Search keyword, or Max Distance (1–35 km) using GPS or Select City.',
        '3. Tap any card to open Product Details (/product/:id) and check its exact Expiry Date badge, MRP savings, and stock.',
        '4. Place an order or contact the seller directly — payment and pickup/collection happen directly between buyer and seller (no online payment gateway fee).',
      ],
      actions: [
        { label: 'Browse Deals (/browse)', to: '/browse' },
        { label: 'Untouched Food', to: '/category/untouched-food' },
      ],
    },
  },
  {
    id: 'security',
    keywords: [
      'security', 'secure', 'safe', 'safety', 'fraud', 'fake', 'scam', 'report',
      'privacy', 'cookie', 'session', 'token', 'password', '2fa', 'expired', 'terms'
    ],
    phrases: ['stay safe', 'secure way', 'report fraud', 'is it safe', 'how secure'],
    reply: {
      title: 'Security & Safe Usage Guidelines',
      text: 'Your account and marketplace interactions follow strict safety protections:',
      steps: [
        '• Account Security: Logins are kept in secure HttpOnly cookies across refreshes; never share your password or 2FA codes.',
        '• Verify Before Paying: Always inspect the product seal, physical quality, and Expiry Date on the card before completing direct payment/pickup.',
        '• Report Suspicious Listings: Tap "🚩 Report Fraud" on any misleading, counterfeit, or expired listing for admin review.',
        '• Platform Rules: Read our updated Terms (/terms) and Privacy Policy (/privacy) anytime.',
      ],
      actions: [
        { label: 'Privacy Policy (/privacy)', to: '/privacy' },
        { label: 'Terms (/terms)', to: '/terms' },
        { label: 'Report App Issue (/feedback)', to: '/feedback' },
      ],
    },
  },
  {
    id: 'guide',
    keywords: [
      'guide', 'instruction', 'instructions', 'help', 'how to use', 'web app', 'navigation',
      'paginator', 'page', 'location', 'gps', 'city', 'dark mode', 'theme', 'distance', 'km'
    ],
    phrases: ['how to use', 'basic instruction', 'web app', 'how it works', 'max distance'],
    reply: {
      title: 'Quick Web App Guide',
      text: 'Everything you need to navigate the Bylot web app smoothly:',
      steps: [
        '• Browse & Paginate: Use category pills, Sort dropdown, Max Distance slider (1–35 km), and the bottom Paginator (Prev / Next / Per page 12, 24, 48).',
        '• Location Setup: Click "Enable GPS" or "Select City" above the deals to find nearby shops.',
        '• Sell & Manage: Open /sell to post surplus goods and /profile to edit stock or view your items.',
        '• Theme & Support: Toggle Dark/Light mode (🌙 / ☀️) in the top header, or check FAQ (/faq).',
      ],
      actions: [
        { label: 'Home (/)', to: '/' },
        { label: 'Sell (/sell)', to: '/sell' },
        { label: 'FAQ (/faq)', to: '/faq' },
      ],
    },
  },
  {
    id: 'untouched',
    keywords: ['untouch', 'untouched', 'unbeatable', 'fresh food', 'catering', 'surplus food'],
    phrases: ['untouched food', 'unbeatable price', 'untouch food'],
    reply: {
      title: 'Untouched Food — Unbeatable Price',
      text: 'Fresh, untouched surplus food listed by local kitchens, bakeries, caterers, and stores at unbeatable discounted prices.',
      steps: [
        '• To Buy: Tap the "🍱 Untouched Food" category pill on Home or visit /category/untouched-food.',
        '• To Sell: Go to /sell and choose "Untouched Food" in the Category dropdown.',
      ],
      actions: [
        { label: 'View Untouched Food', to: '/category/untouched-food' },
        { label: 'List Untouched Food (/sell)', to: '/sell' },
      ],
    },
  },
  {
    id: 'login',
    keywords: ['login', 'sign in', 'register', 'sign up', 'google', 'forgot password', 'reset', 'verify', 'account', 'remember'],
    phrases: ['sign in', 'sign up', 'forgot password', 'google login', 'stay logged in'],
    reply: {
      title: 'Account, Login & Session Help',
      text: 'Sign in once and stay remembered securely across page refreshes:',
      steps: [
        '• New User: Register at /register (or use Google Sign-Up) and click the email verification link.',
        '• Returning User: Sign in at /login; your session refreshes automatically in a secure HttpOnly cookie.',
        '• Forgot Password: Use "Forgot your password?" on /login -> /reset-password.',
      ],
      actions: [
        { label: 'Login (/login)', to: '/login' },
        { label: 'Register (/register)', to: '/register' },
      ],
    },
  },
  {
    id: 'feedback',
    keywords: ['feedback', 'bug', 'problem', 'issue', 'error', 'broken', 'improve', 'improvement', 'suggest', 'contact', 'support'],
    phrases: ['report problem', 'report bug', 'web app problem', 'improvement needed'],
    reply: {
      title: 'Report a Problem or Suggest Improvements',
      text: 'Help us make Bylot better! You can send bug reports or feature ideas directly to our team:',
      steps: [
        '1. Open the Feedback page (/feedback) from the top menu or footer.',
        '2. Pick Problem/Bug, Improvement Idea, UI/Mobile Layout, or Speed.',
        '3. Enter summary, details, and optional page path — your report is stored safely for our engineers.',
      ],
      actions: [
        { label: 'Open Feedback (/feedback)', to: '/feedback' },
        { label: 'Contact Us (/contact)', to: '/contact' },
      ],
    },
  },
];

export function getAssistantResponse(rawQuery = '') {
  const query = String(rawQuery || '').toLowerCase().trim();
  if (!query) {
    return {
      title: 'Bylot Smart Assistant',
      text: 'Ask me how to sell (/sell), how to buy (/browse), safety rules, Untouched Food, or tap any quick topic below!',
      actions: [
        { label: 'Sell (/sell)', to: '/sell' },
        { label: 'Browse (/browse)', to: '/browse' },
      ],
    };
  }

  if (/^(hi|hello|hey|hai|namaste|good\s*(morning|afternoon|evening))\b/.test(query) && query.length < 24) {
    return {
      title: 'Hello! 👋',
      text: 'I can guide you step-by-step on selling products (/sell), buying nearby deals (/browse), staying safe, or reporting an app issue (/feedback). Tap a quick topic or ask away!',
      actions: [
        { label: 'How to Sell (/sell)', to: '/sell' },
        { label: 'Browse Deals (/browse)', to: '/browse' },
      ],
    };
  }

  let bestTopic = null;
  let bestScore = 0;

  for (const topic of KNOWLEDGE_TOPICS) {
    let score = 0;
    for (const phrase of topic.phrases) {
      if (query.includes(phrase)) {
        score += 4;
      }
    }
    for (const kw of topic.keywords) {
      if (query.includes(kw)) {
        score += kw.length >= 6 ? 2 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestTopic = topic;
    }
  }

  if (bestTopic && bestScore > 0) {
    return bestTopic.reply;
  }

  return {
    title: 'How Can I Help?',
    text: 'Try asking about:\n• Selling items (path: /sell)\n• Buying nearby discounts (/browse)\n• Basic web app instructions & 1–35 km GPS filter\n• Security & safe pickup rules\n• Reporting bugs or improvements (/feedback)',
    actions: [
      { label: 'Browse Deals (/browse)', to: '/browse' },
      { label: 'Sell Items (/sell)', to: '/sell' },
      { label: 'Feedback (/feedback)', to: '/feedback' },
    ],
  };
}
