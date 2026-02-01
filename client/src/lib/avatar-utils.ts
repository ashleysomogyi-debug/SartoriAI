export const GENDER_AVATARS = {
  female: "https://d-id-public-bucket.s3.us-west-2.amazonaws.com/alice.jpg",
  male: "https://d-id-public-bucket.s3.us-west-2.amazonaws.com/or-serban.jpg",
} as const;

export function getGenderAwareAvatar(
  existingAvatar: string | undefined | null,
  gender: "male" | "female" = "female"
): string {
  if (existingAvatar && existingAvatar.startsWith("https://")) {
    return existingAvatar;
  }
  return GENDER_AVATARS[gender];
}

export function inferGenderFromName(name: string | undefined | null): "male" | "female" {
  if (!name) return "female";
  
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

export function getAvatarForPersona(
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
  
  const existingAvatar = persona.avatar || persona.imageUrl;
  if (existingAvatar && existingAvatar.startsWith("https://")) {
    return existingAvatar;
  }
  
  const gender = (persona.gender as "male" | "female") || inferGenderFromName(persona.name);
  return GENDER_AVATARS[gender];
}
