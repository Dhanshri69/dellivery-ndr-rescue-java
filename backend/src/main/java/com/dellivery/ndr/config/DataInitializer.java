package com.dellivery.ndr.config;

import com.dellivery.ndr.service.DemoDataService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

@Component
public class DataInitializer implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataInitializer.class);

    private final DemoDataService demoDataService;
    private final boolean seedOnStartup;

    public DataInitializer(
        DemoDataService demoDataService,
        @Value("${app.demo.seed-on-startup:true}") boolean seedOnStartup
    ) {
        this.demoDataService = demoDataService;
        this.seedOnStartup = seedOnStartup;
    }

    @Override
    public void run(String... args) {
        demoDataService.ensureAdminUser();
        demoDataService.ensureSettingsAndIntegrations();
        if (seedOnStartup) {
            var summary = demoDataService.seedDemoData(false);
            if (summary.getOrDefault("seededOrders", 0) > 0) {
                log.info("Seeded {} demo orders and {} NDR cases.", summary.get("seededOrders"), summary.get("seededCases"));
            }
        }
    }
}
