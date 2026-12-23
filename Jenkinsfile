def backend(String action) {
    sshagent(credentials: ['app-server-ssh-key']) {
        sh "bash backend/ci/ec2.sh $action"
    }
}

def website(String action) {
    dir('frontend') {
        withAWS(credentials: 'aws-credentials', region: env.BANK_WEBSITE_REGION) {
            sh "unset BANK_BUILD_DIR; bash deploy/frontend-deploy.sh website $action"
        }
    }
}

pipeline {
    agent any

    tools {
        nodejs 'NodeJS26'
    }

    options {
        skipDefaultCheckout()
        disableRestartFromStage()
        skipStagesAfterUnstable()
        disableConcurrentBuilds()
        timeout(time: 60, unit: 'MINUTES')
    }

    parameters {
        booleanParam(name: 'BACKEND_ROLLBACK_DRILL', defaultValue: false,
            description: 'With S3_WEBSITE=skip, approve an EC2-only cutover, verify it, and restore the previous container.')
        booleanParam(name: 'PACKAGE_BACKEND', defaultValue: false,
            description: 'Build, smoke-test and archive the Linux image on a trusted Docker agent. No EC2 changes.')
        choice(name: 'S3_WEBSITE', choices: ['skip', 'preview', 'publish', 'release'],
            description: 'skip: CI. preview: dry run. publish: S3 only. release: build Docker, deploy EC2 and publish S3 after approval.')
    }

    stages {
        stage('Checkout') {
            steps {
                script {
                    def revision = checkout scm
                    env.GIT_COMMIT = revision.GIT_COMMIT
                    env.GIT_BRANCH = revision.GIT_BRANCH
                }
            }
        }

        stage('Check build tools') {
            steps {
                sh '''
                    java -version
                    javac -version
                    (cd backend && sh ./mvnw -v)
                    bash --version
                    node --version
                    npm --version
                    node -e 'if (process.versions.node.split(".")[0] !== "26") { console.error("Check the Jenkins NodeJS26 tool installation"); process.exit(1); }'
                '''
            }
        }

        stage('Verify prerequisites') {
            steps {
                script {
                    if (params.PACKAGE_BACKEND || params.BACKEND_ROLLBACK_DRILL || params.S3_WEBSITE == 'release') {
                        sh 'docker version'
                    }
                    if (params.S3_WEBSITE in ['preview', 'publish', 'release']) {
                        sh 'aws --version && command -v cmp'
                    }
                    if (params.BACKEND_ROLLBACK_DRILL && params.S3_WEBSITE != 'skip') {
                        error('The backend rollback drill requires S3_WEBSITE=skip.')
                    }
                    if (params.BACKEND_ROLLBACK_DRILL || params.S3_WEBSITE == 'release') {
                        sh 'command -v ssh && command -v ssh-agent'
                    }
                    sh 'bash backend/ci/test-ec2.sh'
                }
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
                            sh 'test -s target/banking-app-0.0.1-SNAPSHOT.jar'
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
                    sh 'npm run test:deploy'
                    sh 'npm test -- --watch=false'
                    sh 'npm run build'
                    sh 'test -s dist/banking-frontend/browser/index.html'
                }
            }
        }

        stage('Package and verify backend image') {
            when { expression { params.PACKAGE_BACKEND || params.BACKEND_ROLLBACK_DRILL || params.S3_WEBSITE == 'release' } }
            steps {
                dir('backend') {
                    sh 'bash ci/package-image.sh'
                }
            }
        }

        stage('Preview release and approve') {
            when { expression { params.S3_WEBSITE in ['preview', 'publish', 'release'] } }
            steps {
                script {
                    def branch = env.BRANCH_NAME ?: env.GIT_BRANCH
                    if (!(branch in ['main', 'origin/main']) || env.CHANGE_ID) {
                        error('Release credentials require a trusted main checkout.')
                    }
                    if (env.BANK_CLOUDFRONT_ID || env.BANK_FRONTEND_BUCKET) {
                        error('Use the dedicated frontend job for CloudFront deployments.')
                    }
                    if (!env.BANK_WEBSITE_REGION?.trim()) {
                        error('Set BANK_WEBSITE_REGION to the verified region of alex-jenkins.')
                    }
                    website('preview')
                    if (params.S3_WEBSITE == 'release') {
                        if (!env.APP_SERVER_IP?.trim()) {
                            error('Set APP_SERVER_IP to the verified BANK-71 host.')
                        }
                        env.RELEASE_TX = sh(script: '''node -p 'require("node:crypto").randomBytes(16).toString("hex")' ''', returnStdout: true).trim()
                        backend('check')
                    }
                    if (params.S3_WEBSITE != 'preview') {
                        def target = params.S3_WEBSITE == 'release' ? "EC2 $env.APP_SERVER_IP and " : ''
                        timeout(time: 15, unit: 'MINUTES') {
                            input message: "Approve $env.GIT_COMMIT for ${target}the listed alex-jenkins root keys? Confirm artifact collisions and recovery options."
                        }
                    }
                }
            }
        }

        stage('Approve backend rollback drill') {
            when { expression { params.BACKEND_ROLLBACK_DRILL } }
            steps {
                script {
                    def branch = env.BRANCH_NAME ?: env.GIT_BRANCH
                    if (!(branch in ['main', 'origin/main']) || env.CHANGE_ID) {
                        error('The backend rollback drill requires a trusted main checkout.')
                    }
                    if (!env.APP_SERVER_IP?.trim() || !env.BANK_BACKEND_APPROVERS?.trim()) {
                        error('Set APP_SERVER_IP to the verified BANK-71 host and BANK_BACKEND_APPROVERS to authorized Jenkins user or group IDs.')
                    }
                    env.RELEASE_TX = sh(script: 'node -p "require(\'node:crypto\').randomBytes(16).toString(\'hex\')"', returnStdout: true).trim()
                    backend('check')
                    timeout(time: 15, unit: 'MINUTES') {
                        input message: "Approve temporary deployment of $env.GIT_COMMIT to $env.APP_SERVER_IP and restoration of the previous backend? S3 will be skipped.",
                            submitter: env.BANK_BACKEND_APPROVERS
                    }
                }
            }
        }

        stage('Deploy backend to EC2') {
            when { expression { params.BACKEND_ROLLBACK_DRILL || params.S3_WEBSITE == 'release' } }
            steps {
                script {
                    backend('deploy')
                    env.BACKEND_SWITCHED = 'yes'
                }
            }
        }

        stage('Verify deployed backend') {
            when { expression { params.BACKEND_ROLLBACK_DRILL || params.S3_WEBSITE == 'release' } }
            steps { script { backend('verify') } }
        }

        stage('Restore previous backend after drill') {
            when { expression { params.BACKEND_ROLLBACK_DRILL } }
            steps {
                script {
                    timeout(time: 10, unit: 'MINUTES') {
                        input message: 'Confirm the deployed backend passed authenticated login and GET /api/accounts through the approved tunnel. Continue to restore the previous backend.',
                            submitter: env.BANK_BACKEND_APPROVERS
                    }
                    env.BACKEND_RESTORE_STARTED = 'yes'
                    backend('rollback')
                    env.BACKEND_SWITCHED = 'no'
                    timeout(time: 10, unit: 'MINUTES') {
                        input message: 'Confirm authenticated login and GET /api/accounts passed on the restored backend.',
                            submitter: env.BANK_BACKEND_APPROVERS
                    }
                }
            }
        }

        stage('Publish Angular to S3') {
            when { expression { params.S3_WEBSITE in ['publish', 'release'] } }
            steps { script { website('publish') } }
        }

        stage('Verify published browser files') {
            when { expression { params.S3_WEBSITE in ['publish', 'release'] } }
            steps {
                script {
                    website('verify')
                    env.SITE_VERIFIED = 'yes'
                }
            }
        }

        stage('Archive build outputs') {
            steps {
                archiveArtifacts artifacts: 'backend/target/banking-app-0.0.1-SNAPSHOT.jar,frontend/dist/banking-frontend/browser/**', fingerprint: true
                script {
                    if (params.PACKAGE_BACKEND || params.BACKEND_ROLLBACK_DRILL || params.S3_WEBSITE == 'release') {
                        archiveArtifacts artifacts: 'backend/target/arcstone-bank-backend-*.tar*', fingerprint: true
                    }
                }
            }
        }
    }

    post {
        unsuccessful {
            script {
                if (params.BACKEND_ROLLBACK_DRILL && env.BACKEND_SWITCHED == 'yes') {
                    if (env.BACKEND_RESTORE_STARTED == 'yes') {
                        echo 'The drill restore did not confirm success. Inspect container state and follow the BANK-71 recovery runbook.'
                    } else {
                        echo 'Backend verification did not complete. Restoring the previous backend.'
                        backend('rollback')
                    }
                } else if (params.S3_WEBSITE == 'release' && env.BACKEND_SWITCHED == 'yes' && env.SITE_VERIFIED != 'yes') {
                    echo 'Release incomplete. Check S3 for partial publication. Restoring this build\'s previous backend.'
                    backend('rollback')
                }
            }
        }
        cleanup {
            echo "Build $env.BUILD_NUMBER $env.GIT_COMMIT | $params.S3_WEBSITE | $currentBuild.currentResult"
        }
    }
}
