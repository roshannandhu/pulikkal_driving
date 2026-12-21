import { useQuery } from '@tanstack/react-query';
import { StyleSheet, Text, View } from 'react-native';
import { api, IS_MOCK_MODE } from '../src/api';

export default function HealthCheckScreen() {
  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: () => api.epAuth06(),
  });

  return (
    <View style={styles.container}>
      <Text style={styles.title} maxFontSizeMultiplier={1.3}>
        Pulikkal Motor Driving School
      </Text>
      <Text style={styles.subtitle} maxFontSizeMultiplier={1.3}>
        Mode: {IS_MOCK_MODE ? 'mock' : 'live'}
      </Text>
      {healthQuery.isLoading ? (
        <Text style={styles.body} maxFontSizeMultiplier={1.3}>
          Checking health…
        </Text>
      ) : healthQuery.isError ? (
        <Text style={styles.error} maxFontSizeMultiplier={1.3}>
          Health check failed: {healthQuery.error.message}
        </Text>
      ) : (
        <Text style={styles.body} maxFontSizeMultiplier={1.3}>
          Health OK: {JSON.stringify(healthQuery.data)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 14,
  },
  body: {
    fontSize: 14,
    textAlign: 'center',
  },
  error: {
    fontSize: 14,
    textAlign: 'center',
  },
});
