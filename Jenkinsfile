pipeline {
    agent any

    options {
        skipDefaultCheckout()
        disableConcurrentBuilds()
        timeout(time: 30, unit: 'MINUTES')
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Check build tools') {
            steps {
                sh '''
                    java -version
                    node --version
                    npm --version
                    node -e 'if (process.versions.node.split(".")[0] !== "26") { console.error("Install Node.js 26 on the Jenkins agent and add it to PATH"); process.exit(1); }'
                '''
            }
        }

        stage('Test and package backend') {
            steps {
                // The Spring context tests require PostgreSQL. Use a dedicated
                // test database initialized with backend/database/schema.sql.
                withCredentials([
                    string(credentialsId: 'bank-ci-db-url', variable: 'DB_URL'),
                    usernamePassword(credentialsId: 'bank-ci-db-login',
                        usernameVariable: 'DB_USER', passwordVariable: 'DB_PASSWORD')
                ]) {
                    withEnv(['DB_SCHEMA=public']) {
                        dir('backend') {
                            // The wrapper is tracked without the executable bit.
                            sh 'sh ./mvnw -B -Dmaven.compiler.proc=full clean verify'
                        }
                    }
                }
            }
            post {
                always {
                    junit testResults: 'backend/target/surefire-reports/TEST-*.xml', allowEmptyResults: true
                }
            }
        }

        stage('Test and build frontend') {
            steps {
                dir('frontend') {
                    sh 'npm ci'
                    sh 'npm test -- --watch=false'
                    sh 'npm run build'
                    sh 'test -f dist/banking-frontend/browser/index.html'
                }
            }
        }

        stage('Archive build outputs') {
            steps {
                archiveArtifacts artifacts: 'backend/target/banking-app-0.0.1-SNAPSHOT.jar,frontend/dist/banking-frontend/browser/**', fingerprint: true
            }
        }
    }
}
