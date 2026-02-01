import amandaFoster from "@/assets/personas/amanda-foster.png";
import davidPark from "@/assets/personas/david-park.png";
import gregSimmons from "@/assets/personas/greg-simmons.png";
import heidiBrockmeyer from "@/assets/personas/heidi-brockmeyer.png";
import karenWhitmore from "@/assets/personas/karen-whitmore.png";
import lindaWu from "@/assets/personas/linda-wu.png";
import marcusThompson from "@/assets/personas/marcus-thompson.png";
import mayaPatel from "@/assets/personas/maya-patel.png";
import rickMorrison from "@/assets/personas/rick-morrison.png";
import robertSterling from "@/assets/personas/robert-sterling.png";
import sarahChen from "@/assets/personas/sarah-chen.png";

export interface PersonaProfile {
  staticAvatar: string;
  videoPresenter: string;
  gender: "male" | "female";
  ageGroup: "young" | "middle" | "senior";
  voiceStyle: string;
}

export const GENDER_AVATARS = {
  female: "https://d-id-public-bucket.s3.us-west-2.amazonaws.com/alice.jpg",
  male: "https://d-id-public-bucket.s3.us-west-2.amazonaws.com/or-serban.jpg",
} as const;

export const PERSONA_PROFILES: Record<string, PersonaProfile> = {
  "sarah chen": {
    staticAvatar: sarahChen,
    videoPresenter: "https://create-images-results.d-id.com/api_docs/assets/noelle.jpeg",
    gender: "female",
    ageGroup: "middle",
    voiceStyle: "female_professional"
  },
  "david park": {
    staticAvatar: davidPark,
    videoPresenter: "https://d-id-public-bucket.s3.us-west-2.amazonaws.com/or-serban.jpg",
    gender: "male",
    ageGroup: "middle",
    voiceStyle: "male_professional"
  },
  "linda wu": {
    staticAvatar: lindaWu,
    videoPresenter: "https://create-images-results.d-id.com/api_docs/assets/noelle.jpeg",
    gender: "female",
    ageGroup: "middle",
    voiceStyle: "female_professional"
  },
  "maya patel": {
    staticAvatar: mayaPatel,
    videoPresenter: "https://d-id-public-bucket.s3.us-west-2.amazonaws.com/alice.jpg",
    gender: "female",
    ageGroup: "young",
    voiceStyle: "female_professional"
  },
  "dr. maya patel": {
    staticAvatar: mayaPatel,
    videoPresenter: "https://d-id-public-bucket.s3.us-west-2.amazonaws.com/alice.jpg",
    gender: "female",
    ageGroup: "young",
    voiceStyle: "female_professional"
  },
  "greg simmons": {
    staticAvatar: gregSimmons,
    videoPresenter: "https://d-id-public-bucket.s3.us-west-2.amazonaws.com/or-serban.jpg",
    gender: "male",
    ageGroup: "middle",
    voiceStyle: "male_professional"
  },
  "karen whitmore": {
    staticAvatar: karenWhitmore,
    videoPresenter: "https://d-id-public-bucket.s3.us-west-2.amazonaws.com/alice.jpg",
    gender: "female",
    ageGroup: "middle",
    voiceStyle: "female_professional"
  },
  "heidi brockmeyer": {
    staticAvatar: heidiBrockmeyer,
    videoPresenter: "https://d-id-public-bucket.s3.us-west-2.amazonaws.com/alice.jpg",
    gender: "female",
    ageGroup: "middle",
    voiceStyle: "female_professional"
  },
  "richard 'rick' morrison": {
    staticAvatar: rickMorrison,
    videoPresenter: "https://d-id-public-bucket.s3.us-west-2.amazonaws.com/or-serban.jpg",
    gender: "male",
    ageGroup: "senior",
    voiceStyle: "male_british"
  },
  "rick morrison": {
    staticAvatar: rickMorrison,
    videoPresenter: "https://d-id-public-bucket.s3.us-west-2.amazonaws.com/or-serban.jpg",
    gender: "male",
    ageGroup: "senior",
    voiceStyle: "male_british"
  },
  "marcus thompson": {
    staticAvatar: marcusThompson,
    videoPresenter: "https://d-id-public-bucket.s3.us-west-2.amazonaws.com/or-serban.jpg",
    gender: "male",
    ageGroup: "middle",
    voiceStyle: "male_professional"
  },
  "valeria cruz": {
    staticAvatar: amandaFoster,
    videoPresenter: "https://d-id-public-bucket.s3.us-west-2.amazonaws.com/alice.jpg",
    gender: "female",
    ageGroup: "middle",
    voiceStyle: "female_professional"
  },
  "alessandro flores": {
    staticAvatar: robertSterling,
    videoPresenter: "https://d-id-public-bucket.s3.us-west-2.amazonaws.com/or-serban.jpg",
    gender: "male",
    ageGroup: "senior",
    voiceStyle: "male_professional"
  },
  "amanda foster": {
    staticAvatar: amandaFoster,
    videoPresenter: "https://d-id-public-bucket.s3.us-west-2.amazonaws.com/alice.jpg",
    gender: "female",
    ageGroup: "middle",
    voiceStyle: "female_professional"
  },
  "robert sterling": {
    staticAvatar: robertSterling,
    videoPresenter: "https://d-id-public-bucket.s3.us-west-2.amazonaws.com/or-serban.jpg",
    gender: "male",
    ageGroup: "senior",
    voiceStyle: "male_british"
  }
};

export function getPersonaProfile(name: string | undefined | null): PersonaProfile | null {
  if (!name) return null;
  const normalizedName = name.toLowerCase().trim();
  return PERSONA_PROFILES[normalizedName] || null;
}

export function inferGenderFromName(name: string | undefined | null): "male" | "female" {
  if (!name) return "female";
  
  const profile = getPersonaProfile(name);
  if (profile) return profile.gender;
  
  const femaleNames = [
    "sarah", "maya", "linda", "karen", "heidi", "valeria", "alice",
    "jennifer", "jessica", "michelle", "amanda", "stephanie", "nicole",
    "elizabeth", "margaret", "diane", "nancy", "emily", "emma", "olivia",
    "sophia", "isabella", "mia", "charlotte", "ava", "amelia"
  ];
  
  const maleNames = [
    "alessandro", "greg", "richard", "rick", "david", "marcus", "james",
    "john", "robert", "michael", "william", "daniel", "matthew", "andrew",
    "joseph", "christopher", "anthony", "mark", "thomas", "steven", "paul",
    "kevin", "brian", "george", "edward", "ronald", "timothy", "jason"
  ];
  
  const firstName = name.split(" ")[0].toLowerCase();
  
  if (femaleNames.some(n => firstName.includes(n))) {
    return "female";
  }
  if (maleNames.some(n => firstName.includes(n))) {
    return "male";
  }
  
  return "female";
}

export function getGenderAwareAvatar(
  existingAvatar: string | undefined | null,
  gender: "male" | "female" = "female"
): string {
  if (existingAvatar && existingAvatar.startsWith("https://")) {
    return existingAvatar;
  }
  return GENDER_AVATARS[gender];
}

export function getStaticAvatarForPersona(
  persona: { 
    avatar?: string; 
    imageUrl?: string; 
    gender?: string; 
    name?: string;
  } | null | undefined
): string {
  if (!persona) {
    return GENDER_AVATARS.female;
  }
  
  const profile = getPersonaProfile(persona.name);
  if (profile) {
    return profile.staticAvatar;
  }
  
  const existingAvatar = persona.avatar || persona.imageUrl;
  if (existingAvatar && (existingAvatar.startsWith("https://") || existingAvatar.startsWith("/"))) {
    return existingAvatar;
  }
  
  const gender = (persona.gender as "male" | "female") || inferGenderFromName(persona.name);
  return GENDER_AVATARS[gender];
}

export function getVideoPresenterForPersona(
  persona: { 
    avatar?: string; 
    imageUrl?: string; 
    gender?: string; 
    name?: string;
  } | null | undefined
): string {
  if (!persona) {
    return GENDER_AVATARS.female;
  }
  
  const profile = getPersonaProfile(persona.name);
  if (profile) {
    return profile.videoPresenter;
  }
  
  const existingAvatar = persona.avatar || persona.imageUrl;
  if (existingAvatar && existingAvatar.startsWith("https://")) {
    return existingAvatar;
  }
  
  const gender = (persona.gender as "male" | "female") || inferGenderFromName(persona.name);
  return GENDER_AVATARS[gender];
}

export function getAvatarForPersona(
  persona: { 
    avatar?: string; 
    imageUrl?: string; 
    gender?: string; 
    name?: string;
  } | null | undefined
): string {
  return getStaticAvatarForPersona(persona);
}

export function getVoiceStyleForPersona(name: string | undefined | null): string {
  const profile = getPersonaProfile(name);
  if (profile) {
    return profile.voiceStyle;
  }
  const gender = inferGenderFromName(name);
  return gender === "male" ? "male_professional" : "female_professional";
}
