import { describe, expect, it } from 'vitest';
import { nameKey, normalName } from '../../apps/api/src/lib/name-key.js';

/**
 * The phonetic key that proposes duplicate patients. Written as tables of
 * spellings met at a Bangladeshi front desk: pairs that are one name and must
 * share a key, and pairs that are different names and must not.
 */
const SAME: Array<[string, string]> = [
  // Mohammad, in full, abbreviated and in Bangla
  ['Md. Abdur Rahman', 'Mohammad Abdur Rahman'],
  ['MD ABDUR RAHMAN', 'Muhammed Abdur Rahman'],
  ['Mohd Karim', 'Mohammed Karim'],
  ['Mohammod Ali', 'Muhammad Ali'],
  ['মোঃ করিম', 'Md Karim'],
  ['মোহাম্মদ আলী', 'Mohammad Ali'],
  ['মুহাম্মদ আলী', 'Md. Ali'],
  // Mosammat
  ['Mst. Rahima Khatun', 'Mosammat Rahima Khatun'],
  ['Most Rahima Khatun', 'Mst Rahima Khatoon'],
  ['মোসাঃ রহিমা খাতুন', 'Mst Rahima Khatun'],
  // Vowels and doubled letters
  ['Abdur Rahman', 'Abdur Rahaman'],
  ['Abdur Rahman', 'Abdur Rohman'],
  ['Hossain', 'Hussain'],
  ['Hossain', 'Hosen'],
  ['Hosain Ahmed', 'Hossain Ahmad'],
  ['Ahmed', 'Ahamed'],
  ['Fatema Begum', 'Fatima Begam'],
  ['Fatemah', 'Fatema'],
  ['Nurul Islam', 'Nurool Eslam'],
  ['Shafiqul Islam', 'Shofiqul Islam'],
  // Digraphs and letters that trade places
  ['Akter', 'Akhter'],
  ['Aktar', 'Akther'],
  ['Chowdhury', 'Choudhury'],
  ['Chowdhury', 'Chaudhuri'],
  ['Bhuiyan', 'Vuiyan'],
  ['Zaman', 'Jaman'],
  ['Aziz', 'Ajij'],
  ['Siddique', 'Siddik'],
  ['Shahidul', 'Sahidul'],
  ['Sheikh Hasina', 'Shaikh Hasina'],
  ['Sarkar', 'Sarker'],
  ['Khatun', 'Khatoon'],
  ['Faruk', 'Pharuk'],
  ['Ghosh', 'Gosh'],
  ['Madhu', 'Modu'],
  ['Uddin', 'Uddeen'],
  // Spacing, case, punctuation, titles
  ['Salahuddin', 'Salah Uddin'],
  ['Nurul Islam', 'NurulIslam'],
  ['  rahim   UDDIN ', 'Rahim Uddin'],
  ['Mr. Kamal Hossain', 'Kamal Hossain'],
  ['Mrs Salma Akter', 'Salma Akter'],
  ['Dr. Anwar Hossain', 'Anwar Hossain'],
  ['Al-Amin', 'Al Amin'],
  // Bangla beside English
  ['করিম উদ্দিন', 'Karim Uddin'],
  ['রহিমা বেগম', 'Rahima Begum'],
  ['আব্দুর রহমান', 'Abdur Rahman'],
  ['ফাতেমা খাতুন', 'Fatema Khatun'],
  ['সালাহউদ্দিন', 'Salahuddin'],
  ['জাহাঙ্গীর আলম', 'Jahangir Alam'],
  ['শফিকুল ইসলাম', 'Shafiqul Islam'],
  ['নাসরিন আক্তার', 'Nasrin Akter'],
  ['আয়েশা সিদ্দিকা', 'Ayesha Siddika'],
  ['আয়েশা', 'আয়েশা'],
  ['বড়ুয়া', 'Barua'],
  ['মোছাঃ সুমাইয়া', 'Mst Sumaiya'],
];

const DIFFERENT: Array<[string, string]> = [
  ['Karim', 'Rahim'],
  ['Rahim Uddin', 'Karim Uddin'],
  ['Abdul Karim', 'Abdul Rahim'],
  ['Mahmud Hasan', 'Mohammad Hasan'],
  ['Mahmud', 'Md'],
  ['Ali', 'Li'],
  ['Islam', 'Salam'],
  ['Amin', 'Momin'],
  ['Salma', 'Salman'],
  ['Kamal', 'Jamal'],
  ['Nasrin', 'Nasima'],
  ['Rahima Begum', 'Rahima Khatun'],
  ['Abdur Rahman', 'Abdur Rahim'],
  ['Shahin', 'Shamim'],
  ['Babul', 'Bulbul'],
  ['করিম', 'রহিম'],
  ['Md Karim', 'Mst Karim'],
  ['Chan Mia', 'Khan Mia'],
  ['Faruk', 'Paruk'],
];

describe('the name key', () => {
  it.each(SAME)('reads %s and %s as one name', (a, b) => {
    expect(nameKey(a), `${a} -> ${nameKey(a)}, ${b} -> ${nameKey(b)}`).toBe(nameKey(b));
  });

  it.each(DIFFERENT)('keeps %s and %s apart', (a, b) => {
    expect(nameKey(a), `${a} and ${b} both -> ${nameKey(a)}`).not.toBe(nameKey(b));
  });

  it('gives nothing for a name with no letters, and never throws', () => {
    for (const blank of ['', '   ', '...', '123', '—']) expect(nameKey(blank)).toBe('');
    expect(() => nameKey('😀 ক্ষ ঞ্জ ৎ ‍')).not.toThrow();
  });

  it('knows its limits: names one vowel apart share a key, which is why a person decides', () => {
    // Different names with one consonant skeleton. The key proposes; it never merges.
    expect(nameKey('Hasan')).toBe(nameKey('Hossain'));
    expect(nameKey('Rahim')).toBe(nameKey('Rahima'));
  });

  it('normalises a name for exact comparison: case and spacing only', () => {
    expect(normalName('  Rahim   UDDIN ')).toBe('rahim uddin');
    expect(normalName('Rahim Uddin')).not.toBe(normalName('Rahim Udin'));
  });
});
