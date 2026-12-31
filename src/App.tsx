import React from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell } from './components/layout/AppShell';
import { PlatformProvider, usePlatform } from './context/PlatformContext';
import { DocumentsModule } from './features/documents/DocumentsModule';
import { EnginesModule } from './features/engines/EnginesModule';
import { FleetModule } from './features/fleet/FleetModule';
import { MaintenanceModule } from './features/maintenance/MaintenanceModule';
import { EquipmentMapModule } from './features/map/EquipmentMapModule';
import { NewsModule } from './features/news/NewsModule';
import { OrganizationModule } from './features/organization/OrganizationModule';
import { ReservedModuleView } from './features/reserved/ReservedModuleView';
import { StaffModule } from './features/staff/StaffModule';

const RouteView: React.FC = () => {
  const { route } = usePlatform();

  switch (route) {
    case 'news':
      return <NewsModule />;
    case 'fleet':
      return <FleetModule />;
    case 'engines':
      return <EnginesModule />;
    case 'tools':
      return <ReservedModuleView kind="tools" />;
    case 'electrical':
      return <ReservedModuleView kind="electrical" />;
    case 'map':
      return (
        <ErrorBoundary scopeLabel="EQUIPMENT MAP">
          <EquipmentMapModule />
        </ErrorBoundary>
      );
    case 'warehouse':
      return <ReservedModuleView kind="warehouse" />;
    case 'maintenance':
      return <MaintenanceModule />;
    case 'documents':
      return <DocumentsModule />;
    case 'organization':
      return <OrganizationModule />;
    case 'staff':
      return <StaffModule />;
    default:
      return <NewsModule />;
  }
};

export const App: React.FC = () => {
  return (
    <ErrorBoundary scopeLabel="ROOT PLATFORM">
      <PlatformProvider>
        <AppShell>
          <RouteView />
        </AppShell>
      </PlatformProvider>
    </ErrorBoundary>
  );
};

export default App;
