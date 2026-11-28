import { createContext, useContext, useState, useEffect, useMemo, ReactNode } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from './AuthContext';

export interface FamilyRecord {
  id: string;
  name: string;
  created_by: string;
}

export interface MemberProfile {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  email: string | null;
}

export interface FamilyMembership {
  id: string;
  family_id: string;
  user_id: string;
  role: string;
  profile?: MemberProfile;
}

/** One entry of the person/household switcher shown on Dashboard, Board, Budgets and Projects. */
export interface MemberOption {
  id: string;
  name: string;
  avatar: string;
  color: string;
  role: string;
  userRole: string;
}

export const OVERALL_OPTION: MemberOption = {
  id: 'overall',
  name: 'Gesamt',
  avatar: '👨‍👩‍👧‍👦',
  color: 'from-turquoise-500 to-turquoise-400',
  role: 'Gesamtansicht',
  userRole: 'admin',
};

/**
 * Loads the signed-in user's family (household), its members and their profiles – once per login.
 * Single source for the household logic that used to be copied into four components.
 */
const useFamilyData = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [families, setFamilies] = useState<FamilyRecord[]>([]);
  const [familyMemberships, setFamilyMemberships] = useState<FamilyMembership[]>([]);
  const [userFamilyId, setUserFamilyId] = useState<string | null>(null);

  const { user } = useAuth();

  useEffect(() => {
    if (!user) {
      setFamilies([]);
      setFamilyMemberships([]);
      setUserFamilyId(null);
      setLoading(false);
      return;
    }

    let cancelled = false;

    const fetchFamilyData = async () => {
      try {
        const { data: membershipData, error: membershipError } = await supabase
          .from('family_members')
          .select('id, family_id, user_id, role')
          .eq('user_id', user.id);

        if (membershipError) throw membershipError;

        const ownMemberships = (membershipData || []) as FamilyMembership[];
        if (ownMemberships.length === 0) {
          if (!cancelled) {
            setUserFamilyId(null);
            setFamilies([]);
            setFamilyMemberships([]);
          }
          return;
        }

        const familyIds = [...new Set(ownMemberships.map((m) => m.family_id))];

        const [{ data: familiesData, error: familiesError }, { data: membersData, error: membersError }] =
          await Promise.all([
            supabase.from('families').select('id, name, created_by').in('id', familyIds),
            supabase.from('family_members').select('id, family_id, user_id, role').in('family_id', familyIds),
          ]);
        if (familiesError) throw familiesError;
        if (membersError) throw membersError;

        const members = (membersData || []) as FamilyMembership[];
        const { data: profilesData, error: profilesError } = await supabase
          .from('profiles')
          .select('id, full_name, avatar_url, email')
          .in('id', [...new Set(members.map((m) => m.user_id))]);
        if (profilesError) console.error('Error fetching member profiles:', profilesError.message);

        const profiles = (profilesData || []) as MemberProfile[];
        if (!cancelled) {
          setUserFamilyId(ownMemberships[0].family_id);
          setFamilies((familiesData || []) as FamilyRecord[]);
          setFamilyMemberships(members.map((m) => ({ ...m, profile: profiles.find((p) => p.id === m.user_id) })));
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : (err as { message?: string })?.message || String(err);
        console.error('Error in useFamilyMemberships:', message);
        if (!cancelled) setError(message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    setLoading(true);
    fetchFamilyData();
    return () => {
      cancelled = true;
    };
  }, [user]);

  // The household is the user's (first) family, whatever it is called.
  const householdFamily = useMemo(
    () => families.find((f) => f.id === userFamilyId),
    [families, userFamilyId],
  );

  const availableMembers = useMemo<MemberOption[]>(() => {
    const options: MemberOption[] = [OVERALL_OPTION];
    if (householdFamily) {
      options.push({
        id: householdFamily.id,
        name: householdFamily.name || 'Haushalt',
        avatar: '🏠',
        color: 'from-orange-500 to-orange-400',
        role: 'Unser Haushalt',
        userRole: 'admin',
      });
    }
    for (const fm of familyMemberships.filter((m) => m.family_id === userFamilyId)) {
      options.push({
        id: fm.user_id,
        name: fm.profile?.full_name || fm.profile?.email || 'Unbekannt',
        avatar: '👤',
        color: 'from-gray-500 to-gray-400',
        role: fm.role,
        userRole: fm.role,
      });
    }
    return options;
  }, [familyMemberships, householdFamily, userFamilyId]);

  return { familyMemberships, families, householdFamily, availableMembers, userFamilyId, loading, error };
};

type FamilyContextValue = ReturnType<typeof useFamilyData>;

const FamilyContext = createContext<FamilyContextValue | undefined>(undefined);

export const FamilyProvider = ({ children }: { children: ReactNode }) => (
  <FamilyContext.Provider value={useFamilyData()}>{children}</FamilyContext.Provider>
);

export const useFamilyMemberships = (): FamilyContextValue => {
  const context = useContext(FamilyContext);
  if (!context) throw new Error('useFamilyMemberships must be used within a FamilyProvider');
  return context;
};
