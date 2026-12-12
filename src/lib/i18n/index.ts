export const translations = {
  en: {
    hero: {
      title: "Browser tools for files, code, PDFs, and images.",
      subtitle: "Local-first utilities without an account.",
      desc: "215 browser tools by KaruviLab. Core tools run locally on your device, and network tools state when they connect.",
      tag: "Local-first browser tools"
    },
    common: {
      search: "Search tools... (⌘K)",
      popular: "Most popular",
      favorites: "Personal favorites",
      recent: "Recently used",
      all: "All tools",
      settings: "Settings",
      home: "Home",
      about: "About",
      help: "Help",
      privacy: "Privacy",
      terms: "Terms",
      disclaimer: "Disclaimer",
    }
  },
  hi: {
    hero: {
      title: "फ़ाइलों, कोड, PDF और छवियों के लिए ब्राउज़र टूल।",
      subtitle: "बिना खाते के लोकल-फ़र्स्ट उपयोगिताएँ।",
      desc: "KaruviLab के 215 ब्राउज़र टूल। मुख्य टूल आपके डिवाइस पर लोकल चलते हैं, और नेटवर्क टूल कनेक्शन की स्पष्ट जानकारी देते हैं।",
      tag: "लोकल-फ़र्स्ट ब्राउज़र टूल"
    },
    common: {
      search: "उपकरण खोजें... (⌘K)",
      popular: "सबसे लोकप्रिय",
      favorites: "व्यक्तिगत पसंदीदा",
      recent: "हाल ही में उपयोग किए गए",
      all: "सभी उपकरण",
      settings: "सेटिंग्स",
      home: "होम",
      about: "के बारे में",
      help: "सहायता",
      privacy: "गोपनीयता",
      terms: "शर्तें",
      disclaimer: "अस्वीकरण",
    }
  },
  ta: {
    hero: {
      title: "கோப்புகள், குறியீடு, PDF மற்றும் படங்களுக்கான உலாவி கருவிகள்.",
      subtitle: "கணக்கு இல்லாமல் உள்ளூர்-முதல் பயன்பாடுகள்.",
      desc: "KaruviLab-இன் 215 உலாவி கருவிகள். முக்கிய கருவிகள் உங்கள் சாதனத்தில் உள்ளூரில் இயங்கும்; இணையம் தேவைப்படும் கருவிகள் அதைத் தெளிவாகக் குறிப்பிடும்.",
      tag: "உள்ளூர்-முதல் உலாவி கருவிகள்"
    },
    common: {
      search: "கருவிகளைத் தேடுங்கள்... (⌘K)",
      popular: "மிகவும் பிரபலமானவை",
      favorites: "தனிப்பட்ட விருப்பமானவை",
      recent: "சமீபத்தில் பயன்படுத்தப்பட்டவை",
      all: "அனைத்து கருவிகள்",
      settings: "அமைப்புகள்",
      home: "முகப்பு",
      about: "பற்றி",
      help: "உதவி",
      privacy: "தனியுரிமை",
      terms: "விதிமுறைகள்",
      disclaimer: "பொறுப்புத் துறப்பு",
    }
  }
};

export type Locale = keyof typeof translations;
export type TranslationPath = string;

export function getTranslation(locale: string, path: string): string {
  const parts = path.split('.');
  let current: unknown = translations[locale as Locale] || translations.en;

  for (const part of parts) {
    if (typeof current !== 'object' || current === null || !(part in current)) {
      return path;
    }
    current = (current as Record<string, unknown>)[part];
  }

  return typeof current === 'string' ? current : path;
}
