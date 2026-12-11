import { Stack } from 'expo-router/stack';

/**
 * The stable navigation stack every primary tab owns. Headers stay hidden
 * because each tab's root screen draws its own title.
 */
export const TabStack = () => <Stack screenOptions={{ headerShown: false }} />;
