
import * as SplashScreen from 'expo-splash-screen';
import { Text } from 'react-native';
import '@/global.css';
import { SafeAreaView } from 'react-native-safe-area-context';

SplashScreen.preventAutoHideAsync();

export default function TabLayout() {
  return (
    <SafeAreaView>
      <Text>test</Text>
    </SafeAreaView>
  );
}
